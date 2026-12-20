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


@pytest.fixture
def aws():
    with mock_aws():
        api._db = None
        client = boto3.client('dynamodb', region_name='ap-south-1')
        for name, key in TABLES.items():
            client.create_table(
                TableName='blanket-run-' + name,
                KeySchema=[{'AttributeName': key, 'KeyType': 'HASH'}],
                AttributeDefinitions=[{'AttributeName': key, 'AttributeType': 'S'}],
                BillingMode='PAY_PER_REQUEST',
            )
        yield
        api._db = None


def call(method, path, body=None, token='coordinator-demo', raw_body=None):
    event = {
        'requestContext': {'http': {'method': method}},
        'rawPath': path,
        'headers': {'x-demo-token': token},
    }
    if raw_body is not None:
        event['body'] = raw_body
    elif body is not None:
        event['body'] = json.dumps(body)
    result = api.handler(event, None)
    return result['statusCode'], json.loads(result['body'] or '{}')


def jwt_call(method, path, group, subject, organization_id, body=None):
    api.table('organization-mappings').put_item(Item={
        'userSub': subject,
        'role': {
            'Coordinator': 'coordinator',
            'CollectionCentre': 'collection-centre',
            'Shelter': 'shelter',
            'Volunteer': 'volunteer',
        }[group],
        'organizationId': organization_id,
        'active': True,
    })
    result = api.handler({
        'requestContext': {
            'http': {'method': method},
            'authorizer': {'jwt': {'claims': {
                'sub': subject,
                'cognito:groups': [group],
                'token_use': 'access',
                'client_id': 'test-client-id',
            }}},
        },
        'rawPath': path,
        'headers': {},
        'body': json.dumps(body) if body is not None else None,
    }, None)
    return result['statusCode'], json.loads(result['body'] or '{}')


def create_lot(quantity=20):
    status, lot = call('POST', '/donations', {
        'collectionPointId': 'CP-001',
        'itemType': 'BLANKET',
        'quantity': quantity,
    })
    assert status == 201
    return lot


def create_request(shelter_id='SH-001', quantity=20):
    token = 'shelter-hope-demo' if shelter_id == 'SH-001' else 'shelter-haven-demo'
    status, request = call('POST', '/requests', {
        'itemType': 'BLANKET',
        'quantity': quantity,
        'priority': 'NORMAL',
    }, token=token)
    assert status == 201
    return request


def test_non_object_json_bodies_return_400(aws):
    for body in ('null', '[]', '"not-an-object"', '1'):
        status, response = call('POST', '/donations', raw_body=body)
        assert status == 400
        assert response == {'error': 'Request body must be a JSON object'}


def test_donation_verification_cannot_exceed_registration(aws):
    lot = create_lot(quantity=5)

    status, response = call('POST', f"/donations/{lot['lotId']}/verify", {
        'quantity': 6,
        'condition': 'GOOD',
    })

    assert status == 422
    assert response['error'] == 'Verified quantity exceeds registered quantity'
    stored = api.table('inventory-lots').get_item(Key={'lotId': lot['lotId']})['Item']
    assert stored['status'] == 'REGISTERED'
    assert stored['physicalQty'] == stored['availableQty'] == 0


def test_parallel_allocations_for_one_request_serialize_on_version(aws, monkeypatch):
    lots = [create_lot(), create_lot()]
    for lot in lots:
        assert call('POST', f"/donations/{lot['lotId']}/verify", {
            'quantity': 20,
            'condition': 'GOOD',
        })[0] == 200
    request = create_request(quantity=20)
    transaction_barrier = Barrier(2)
    transaction_lock = Lock()
    transact = api.db().meta.client.transact_write_items

    def serialize_transactions(**kwargs):
        transaction_barrier.wait()
        with transaction_lock:
            return transact(**kwargs)

    monkeypatch.setattr(api.db().meta.client, 'transact_write_items', serialize_transactions)

    def allocate(index):
        return call('POST', f"/requests/{request['requestId']}/allocate", {
            'lotId': lots[index]['lotId'],
            'quantity': 20,
            'expectedVersion': 1,
            'idempotencyKey': f'request-race-key-{index:02d}',
        })[0]

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(allocate, (0, 1)))

    stored_request = api.table('shelter-requests').get_item(
        Key={'requestId': request['requestId']},
    )['Item']
    allocations = api.table('allocations').scan()['Items']
    assert sorted(statuses) == [201, 409], (statuses, stored_request, allocations)
    assert stored_request['version'] == 2
    assert len(allocations) == 1
    assert call('GET', '/ledger/verify')[1]['balanced'] is True


def test_ledger_flags_surplus_as_a_discrepancy(aws):
    request = create_request(quantity=5)
    api.table('deliveries').put_item(Item={
        'deliveryId': 'DEL-SURPLUS',
        'requestId': request['requestId'],
        'destinationShelterId': 'SH-001',
        'quantity': 8,
        'acceptedQty': 8,
        'status': 'ACCEPTED',
    })

    status, result = call('GET', '/ledger/verify')

    assert status == 200
    assert result['balanced'] is False
    assert result['errors'] == [{
        'requestId': request['requestId'],
        'reason': 'Request has an over-allocation',
    }]


def test_demo_mode_misconfiguration_fails_closed(monkeypatch, aws):
    monkeypatch.setenv('DEMO_MODE', 'true')
    monkeypatch.setenv('ENVIRONMENT_NAME', 'prod')

    status, response = call('GET', '/health')

    assert status == 503
    assert response == {'error': 'Demo mode is only allowed in the demo environment'}
    assert call('POST', '/demo/reset', {'confirm': True})[0] == 503


def test_shelter_ownership_and_role_payload_cannot_escalate(aws):
    status, request = jwt_call(
        'POST',
        '/requests',
        'Shelter',
        'shelter-one',
        'SH-001',
        {'itemType': 'BLANKET', 'quantity': 10, 'role': 'coordinator'},
    )
    assert status == 201

    assert jwt_call(
        'GET',
        '/requests',
        'Shelter',
        'shelter-two',
        'SH-002',
    )[1]['items'] == []
    assert jwt_call(
        'PATCH',
        f"/requests/{request['requestId']}",
        'Shelter',
        'shelter-two',
        'SH-002',
        {'quantity': 1, 'expectedVersion': 1, 'role': 'coordinator'},
    )[0] == 403
    assert jwt_call(
        'GET',
        '/dashboard',
        'Shelter',
        'shelter-two',
        'SH-002',
    )[0] == 403


def test_volunteer_cannot_claim_or_read_another_volunteers_task(aws):
    lot = create_lot(quantity=10)
    assert call('POST', f"/donations/{lot['lotId']}/verify", {
        'quantity': 10,
        'condition': 'GOOD',
    })[0] == 200
    request = create_request(quantity=10)
    _, allocation = call('POST', f"/requests/{request['requestId']}/allocate", {
        'lotId': lot['lotId'],
        'quantity': 10,
        'expectedVersion': 1,
        'idempotencyKey': 'volunteer-owner-key',
    })
    task_id = allocation['task']['taskId']

    assert jwt_call(
        'POST',
        f'/tasks/{task_id}/claim',
        'Volunteer',
        'volunteer-one',
        'VO-001',
    )[0] == 200
    assert jwt_call(
        'GET',
        '/tasks',
        'Volunteer',
        'volunteer-two',
        'VO-002',
    )[1]['items'] == []
    assert jwt_call(
        'POST',
        f'/tasks/{task_id}/claim',
        'Volunteer',
        'volunteer-two',
        'VO-002',
    )[0] == 409
    assert call('GET', '/ledger/verify')[1]['balanced'] is True
