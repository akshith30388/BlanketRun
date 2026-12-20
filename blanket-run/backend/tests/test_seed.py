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
}


@pytest.fixture
def aws(monkeypatch):
    monkeypatch.setenv('AWS_DEFAULT_REGION', 'ap-south-1')
    monkeypatch.setenv('DEMO_MODE', 'true')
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


def test_demo_routes_blocked_when_demo_mode_disabled(aws, monkeypatch):
    monkeypatch.setenv('DEMO_MODE', 'false')
    assert call('POST', '/demo/seed')[0] == 403
    assert call('POST', '/demo/reset', body={'confirm': True})[0] == 403


def test_demo_routes_coordinator_only(aws):
    assert call('POST', '/demo/seed', 'hope')[0] == 403
    assert call('POST', '/demo/seed', 'ava')[0] == 403
    assert call('POST', '/demo/reset', 'hope', {'confirm': True})[0] == 403
    assert call('POST', '/demo/reset', 'ava', {'confirm': True})[0] == 403


def test_seed_is_deterministic_and_idempotent(aws):
    status, first = call('POST', '/demo/seed')
    assert status == 200 and first['created'] == {'lots': 3, 'requests': 2, 'events': 5}

    status, second = call('POST', '/demo/seed')
    assert status == 200
    assert second['created'] == {'lots': 0, 'requests': 0, 'events': 0}
    assert second['skipped'] == {'lots': 3, 'requests': 2, 'events': 5}

    lots = call('GET', '/inventory')[1]['items']
    reqs = call('GET', '/requests')[1]['items']
    assert len(lots) == 3
    assert len(reqs) == 2
    assert call('GET', '/ledger/verify')[1]['balanced'] is True


def test_reset_requires_confirmation_and_clears_tables(aws):
    assert call('POST', '/demo/seed')[0] == 200
    assert call('POST', '/demo/reset', body={})[0] == 400
    assert call('POST', '/demo/reset', body={'confirm': False})[0] == 400

    status, result = call('POST', '/demo/reset', body={'confirm': True})
    assert status == 200 and result['reset'] is True
    assert result['deleted']['inventory-lots'] == 3
    assert result['deleted']['shelter-requests'] == 2

    assert call('GET', '/inventory')[1]['items'] == []
    assert call('GET', '/requests')[1]['items'] == []
    events = call('GET', '/events')[1]['items']
    assert len(events) == 1 and events[0]['eventType'] == 'DEMO_RESET'
    assert call('GET', '/ledger/verify')[1]['balanced'] is True
