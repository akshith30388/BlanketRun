import json
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Lock

import boto3
import pytest
from moto import mock_aws
from src import handler as api

TABLES = {
    'inventory-lots': 'lotId',
    'shelter-requests': 'requestId',
    'pickup-tasks': 'taskId',
    'deliveries': 'deliveryId',
    'allocations': 'allocationId',
    'audit-events': 'eventId',
    'organization-mappings': 'userSub',
}
TOKENS = {
    'coordinator': 'coordinator-demo',
    'hope': 'shelter-hope-demo',
    'haven': 'shelter-haven-demo',
    'ava': 'volunteer-ava-demo',
    'raj': 'volunteer-raj-demo',
}


@pytest.fixture
def aws(monkeypatch):
    monkeypatch.setenv('AWS_DEFAULT_REGION', 'ap-south-1')
    with mock_aws():
        api._db = None
        db = boto3.client('dynamodb', region_name='ap-south-1')
        for name, key in TABLES.items():
            db.create_table(
                TableName='blanket-run-' + name,
                KeySchema=[{'AttributeName': key, 'KeyType': 'HASH'}],
                AttributeDefinitions=[{'AttributeName': key, 'AttributeType': 'S'}],
                BillingMode='PAY_PER_REQUEST',
            )
        yield
        api._db = None


def call(method, path, who='coordinator', body=None):
    result = api.handler(
        {
            'requestContext': {'http': {'method': method}},
            'rawPath': path,
            'headers': {'x-demo-token': TOKENS[who]},
            'body': json.dumps(body) if body is not None else None,
        },
        None,
    )
    return result['statusCode'], json.loads(result['body'] or '{}')


def make_verified_lot(qty=50, item_type='BLANKET', point='CP-001'):
    _, lot = call('POST', '/donations', body={'collectionPointId': point, 'itemType': item_type, 'quantity': qty})
    assert call('POST', f"/donations/{lot['lotId']}/verify", body={'quantity': qty, 'condition': 'GOOD'})[0] == 200
    return lot['lotId']


def make_req(who='hope', qty=30, item_type='BLANKET', priority='NORMAL'):
    _, req = call('POST', '/requests', who, {'itemType': item_type, 'quantity': qty, 'priority': priority})
    return req['requestId']


def test_redirect_updates_both_shelter_requests_and_ledger(aws):
    lot = make_verified_lot(qty=40)
    hope_req = make_req('hope', qty=20, priority='NORMAL')
    haven_req = make_req('haven', qty=25, priority='URGENT')

    _, alloc = call(
        'POST',
        f'/requests/{hope_req}/allocate',
        body={'lotId': lot, 'quantity': 20, 'expectedVersion': 1, 'idempotencyKey': 'redir-key-0001'},
    )
    tid = alloc['task']['taskId']
    did = alloc['delivery']['deliveryId']
    assert call('POST', f'/tasks/{tid}/claim', 'ava')[0] == 200
    assert call('POST', f'/tasks/{tid}/pickup', 'ava')[0] == 200
    assert call('POST', f'/deliveries/{did}/transit', 'ava')[0] == 200

    status, redirected = call('POST', f'/deliveries/{did}/redirect', body={'shelterId': 'SH-002'})
    assert status == 200
    assert redirected['destinationShelterId'] == 'SH-002'
    assert redirected['originalShelterId'] == 'SH-001'
    assert redirected['requestId'] == haven_req
    assert redirected['originalRequestId'] == hope_req

    reqs = {r['requestId']: r for r in call('GET', '/requests')[1]['items']}
    assert reqs[hope_req]['progress']['inTransit'] == 0
    assert reqs[haven_req]['progress']['inTransit'] == 20
    assert call('GET', '/ledger/verify')[1]['balanced'] is True


def test_redirect_rejected_without_compatible_need(aws):
    lot = make_verified_lot(qty=20)
    hope_req = make_req('hope', qty=20)
    # Haven only needs JACKET, not BLANKET
    make_req('haven', qty=20, item_type='JACKET')

    _, alloc = call(
        'POST',
        f'/requests/{hope_req}/allocate',
        body={'lotId': lot, 'quantity': 20, 'expectedVersion': 1, 'idempotencyKey': 'redir-key-0002'},
    )
    tid, did = alloc['task']['taskId'], alloc['delivery']['deliveryId']
    call('POST', f'/tasks/{tid}/claim', 'ava')
    call('POST', f'/tasks/{tid}/pickup', 'ava')
    call('POST', f'/deliveries/{did}/transit', 'ava')

    assert call('POST', f'/deliveries/{did}/redirect', body={'shelterId': 'SH-002'})[0] == 409


def test_allocation_idempotency_replay_and_conflict(aws):
    lot = make_verified_lot(qty=50)
    rid = make_req('hope', qty=30)
    payload = {'lotId': lot, 'quantity': 20, 'expectedVersion': 1, 'idempotencyKey': 'idem-key-123456'}

    s1, r1 = call('POST', f'/requests/{rid}/allocate', body=payload)
    s2, r2 = call('POST', f'/requests/{rid}/allocate', body=payload)
    assert s1 == 201 and s2 == 200
    assert r1['allocation']['allocationId'] == r2['allocation']['allocationId']

    # Reusing same idempotency key with different quantity must return 409
    bad_payload = {**payload, 'quantity': 10}
    assert call('POST', f'/requests/{rid}/allocate', body=bad_payload)[0] == 409

    inv = call('GET', '/inventory')[1]['items'][0]
    assert (inv['physicalQty'], inv['reservedQty'], inv['availableQty']) == (50, 20, 30)


def test_parallel_allocations_never_oversell_inventory(aws, monkeypatch):
    lot = make_verified_lot(qty=20)
    r1 = make_req('hope', qty=20)
    r2 = make_req('haven', qty=20)
    transaction_barrier = Barrier(6)
    transaction_lock = Lock()
    transact = api.db().meta.client.transact_write_items

    def serialize_transactions(**kwargs):
        transaction_barrier.wait()
        with transaction_lock:
            return transact(**kwargs)

    monkeypatch.setattr(api.db().meta.client, 'transact_write_items', serialize_transactions)

    def try_alloc(idx):
        rid = r1 if idx % 2 == 0 else r2
        return call(
            'POST',
            f'/requests/{rid}/allocate',
            body={'lotId': lot, 'quantity': 20, 'expectedVersion': 1, 'idempotencyKey': f'race-key-{idx:04d}'},
        )[0]

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(try_alloc, range(6)))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 5
    inv = call('GET', '/inventory')[1]['items'][0]
    assert inv['availableQty'] == 0 and inv['reservedQty'] == 20 and inv['physicalQty'] == 20
    assert call('GET', '/ledger/verify')[1]['balanced'] is True


def test_partial_confirmation_and_invalid_transitions(aws):
    lot = make_verified_lot(qty=30)
    rid = make_req('hope', qty=20)
    _, alloc = call(
        'POST',
        f'/requests/{rid}/allocate',
        body={'lotId': lot, 'quantity': 20, 'expectedVersion': 1, 'idempotencyKey': 'partial-key-001'},
    )
    tid, did, aid = alloc['task']['taskId'], alloc['delivery']['deliveryId'], alloc['allocation']['allocationId']

    # Invalid transitions before claim/pickup
    assert call('POST', f'/deliveries/{did}/transit', 'ava')[0] == 403
    assert call('POST', f'/deliveries/{did}/complete', 'ava')[0] == 403
    assert call('POST', f'/deliveries/{did}/confirm', 'hope', {'acceptedQty': 20})[0] == 409

    # Valid progression up to pickup
    assert call('POST', f'/tasks/{tid}/claim', 'ava')[0] == 200
    assert call('POST', f'/tasks/{tid}/pickup', 'ava')[0] == 200

    # Release after pickup must be rejected
    assert call('POST', f'/allocations/{aid}/release')[0] == 409

    # Cannot complete before transit
    assert call('POST', f'/deliveries/{did}/complete', 'ava')[0] == 409
    assert call('POST', f'/deliveries/{did}/transit', 'ava')[0] == 200
    assert call('POST', f'/deliveries/{did}/complete', 'ava')[0] == 200

    # Confirm partial quantity (18 of 20 accepted)
    assert call('POST', f'/deliveries/{did}/confirm', 'hope', {'acceptedQty': 21})[0] == 422
    status, confirmed = call('POST', f'/deliveries/{did}/confirm', 'hope', {'acceptedQty': 18})
    assert status == 200 and confirmed['acceptedQty'] == 18

    req = call('GET', '/requests')[1]['items'][0]
    assert req['progress']['accepted'] == 18
    assert req['progress']['unallocated'] == 2
    assert call('GET', '/ledger/verify')[1]['balanced'] is True
