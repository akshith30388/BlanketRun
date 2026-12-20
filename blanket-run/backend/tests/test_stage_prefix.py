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


def http_api_v2_event(method, raw_path, stage=None, token=None):
    rc = {'http': {'method': method, 'path': raw_path}}
    if stage is not None:
        rc['stage'] = stage
    headers = {'x-demo-token': token} if token else {}
    return {
        'version': '2.0',
        'rawPath': raw_path,
        'rawQueryString': 'foo=bar',
        'headers': headers,
        'requestContext': rc,
    }


def test_health_without_stage_prefix(monkeypatch):
    monkeypatch.setenv('DEMO_MODE', 'false')
    res = api.handler(http_api_v2_event('GET', '/health'), None)
    assert res['statusCode'] == 200
    body = json.loads(res['body'])
    assert body['status'] == 'ok'
    assert body['demoMode'] is False


def test_health_with_v1_stage_prefix(monkeypatch):
    monkeypatch.setenv('DEMO_MODE', 'true')
    res = api.handler(http_api_v2_event('GET', '/v1/health', stage='v1'), None)
    assert res['statusCode'] == 200
    body = json.loads(res['body'])
    assert body['status'] == 'ok'
    assert body['demoMode'] is True


def test_dashboard_with_v1_stage_prefix(aws):
    res = api.handler(http_api_v2_event('GET', '/v1/dashboard', stage='v1', token='coordinator-demo'), None)
    assert res['statusCode'] == 200
    body = json.loads(res['body'])
    assert body['source'] == 'dynamodb'


def test_default_stage_preserves_paths():
    ok = api.handler(http_api_v2_event('GET', '/health', stage='$default'), None)
    assert ok['statusCode'] == 200

    # Must NOT strip /v1 when stage is $default
    not_stripped = api.handler(http_api_v2_event('GET', '/v1/health', stage='$default', token='coordinator-demo'), None)
    assert not_stripped['statusCode'] == 404


def test_partial_stage_match_and_unknown_routes_not_stripped():
    # /v10/health must NOT have /v1 stripped when stage is v1
    partial = api.handler(http_api_v2_event('GET', '/v10/health', stage='v1', token='coordinator-demo'), None)
    assert partial['statusCode'] == 404

    # Legitimate unknown route under v1 still returns 404
    missing = api.handler(http_api_v2_event('GET', '/v1/missing', stage='v1', token='coordinator-demo'), None)
    assert missing['statusCode'] == 404
    assert json.loads(missing['body'])['error'] == 'Route not found'
