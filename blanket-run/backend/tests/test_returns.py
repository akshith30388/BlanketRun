import json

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


def setup_in_transit():
    _, lot = call('POST', '/donations', body={'collectionPointId': 'CP-001', 'itemType': 'BLANKET', 'quantity': 50})
    call('POST', f"/donations/{lot['lotId']}/verify", body={'quantity': 50, 'condition': 'GOOD'})
    _, req = call('POST', '/requests', 'hope', {'itemType': 'BLANKET', 'quantity': 30, 'priority': 'URGENT'})
    _, alloc = call(
        'POST',
        f"/requests/{req['requestId']}/allocate",
        body={'lotId': lot['lotId'], 'quantity': 30, 'expectedVersion': 1, 'idempotencyKey': 'return-test-key-01'},
    )
    tid = alloc['task']['taskId']
    did = alloc['delivery']['deliveryId']
    assert call('POST', f'/tasks/{tid}/claim', 'ava')[0] == 200
    assert call('POST', f'/tasks/{tid}/pickup', 'ava')[0] == 200
    assert call('POST', f'/deliveries/{did}/transit', 'ava')[0] == 200
    return lot['lotId'], req['requestId'], did


def test_return_initiation_does_not_restore_inventory(aws):
    _, _, did = setup_in_transit()

    # Cannot verify before initiating return
    assert call('POST', f'/deliveries/{did}/return/verify', body={'returnedQty': 30, 'condition': 'GOOD'})[0] == 409

    # Wrong volunteer cannot initiate
    assert call('POST', f'/deliveries/{did}/return', 'raj', {'reason': 'Wrong runner'})[0] == 403

    # Owning volunteer initiates return
    status, updated = call('POST', f'/deliveries/{did}/return', 'ava', {'reason': 'Shelter closed'})
    assert status == 200 and updated['status'] == 'RETURN_PENDING'

    # Inventory must STILL be 20 (NOT restored yet!)
    inv = call('GET', '/inventory')[1]['items'][0]
    assert (inv['physicalQty'], inv['reservedQty'], inv['availableQty']) == (20, 0, 20)
    assert call('GET', '/ledger/verify')[1]['balanced'] is True


def test_verified_good_return_restores_inventory_atomically(aws):
    _, _, did = setup_in_transit()
    assert call('POST', f'/deliveries/{did}/return', 'ava', {'reason': 'Surplus returned'})[0] == 200

    # Non-coordinator cannot verify
    assert call('POST', f'/deliveries/{did}/return/verify', 'ava', {'returnedQty': 30, 'condition': 'GOOD'})[0] == 403
    assert call('POST', f'/deliveries/{did}/return/verify', 'hope', {'returnedQty': 30, 'condition': 'GOOD'})[0] == 403

    # Exceeding delivery quantity rejected
    assert call('POST', f'/deliveries/{did}/return/verify', body={'returnedQty': 31, 'condition': 'GOOD'})[0] == 422

    # Coordinator verifies 25 good items returned
    status, done = call('POST', f'/deliveries/{did}/return/verify', body={'returnedQty': 25, 'condition': 'GOOD'})
    assert status == 200 and done['status'] == 'RETURNED' and done['restoredQty'] == 25

    inv = call('GET', '/inventory')[1]['items'][0]
    assert (inv['physicalQty'], inv['reservedQty'], inv['availableQty']) == (45, 0, 45)
    assert call('GET', '/ledger/verify')[1]['balanced'] is True

    # Duplicate verify must fail with 409 (no double restoration)
    assert call('POST', f'/deliveries/{did}/return/verify', body={'returnedQty': 25, 'condition': 'GOOD'})[0] == 409


def test_damaged_return_does_not_restore_available_stock(aws):
    _, _, did = setup_in_transit()
    assert call('POST', f'/deliveries/{did}/return', 'coordinator', {'reason': 'Water damage'})[0] == 200

    status, done = call('POST', f'/deliveries/{did}/return/verify', body={'returnedQty': 30, 'condition': 'DAMAGED'})
    assert status == 200 and done['status'] == 'RETURNED' and done['restoredQty'] == 0

    inv = call('GET', '/inventory')[1]['items'][0]
    assert (inv['physicalQty'], inv['reservedQty'], inv['availableQty']) == (20, 0, 20)
    assert call('GET', '/ledger/verify')[1]['balanced'] is True

    events = [e['eventType'] for e in call('GET', '/events')[1]['items']]
    assert 'DELIVERY_RETURN_INITIATED' in events
    assert 'RETURN_VERIFIED' in events
