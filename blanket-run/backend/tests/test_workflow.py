import json
import os
from concurrent.futures import ThreadPoolExecutor

import boto3
import pytest
from moto import mock_aws
from src import handler as api

TABLES = {'inventory-lots':'lotId','shelter-requests':'requestId','pickup-tasks':'taskId','deliveries':'deliveryId','allocations':'allocationId','audit-events':'eventId'}
TOKENS = {'coordinator':'coordinator-demo','hope':'shelter-hope-demo','haven':'shelter-haven-demo','ava':'volunteer-ava-demo','raj':'volunteer-raj-demo'}

@pytest.fixture
def aws(monkeypatch):
    monkeypatch.setenv('AWS_DEFAULT_REGION','ap-south-1')
    with mock_aws():
        api._db = None
        db = boto3.client('dynamodb',region_name='ap-south-1')
        for name,key in TABLES.items():
            db.create_table(TableName='blanket-run-'+name,KeySchema=[{'AttributeName':key,'KeyType':'HASH'}],AttributeDefinitions=[{'AttributeName':key,'AttributeType':'S'}],BillingMode='PAY_PER_REQUEST')
        yield
        api._db = None

def call(method,path,who='coordinator',body=None):
    result=api.handler({'requestContext':{'http':{'method':method}},'rawPath':path,'headers':{'x-demo-token':TOKENS[who]},'body':json.dumps(body) if body is not None else None},None)
    return result['statusCode'],json.loads(result['body'] or '{}')

def make_lot():
    status,lot=call('POST','/donations',body={'collectionPointId':'CP-001','itemType':'BLANKET','quantity':50})
    assert status==201
    assert call('POST',f"/donations/{lot['lotId']}/verify",body={'quantity':50,'condition':'GOOD'})[0]==200
    return lot['lotId']

def make_request(who='hope',quantity=30):
    status,request=call('POST','/requests',who,{'itemType':'BLANKET','quantity':quantity,'priority':'URGENT'})
    assert status==201
    return request['requestId']

def test_health_and_auth(aws):
    assert call('GET','/health')[0]==200
    assert call('GET','/dashboard','ava')[0]==403
    assert call('POST','/requests','coordinator',{'itemType':'BLANKET','quantity':1})[0]==403

def test_full_flow_and_ledger(aws):
    lot=make_lot(); rid=make_request()
    status,match=call('GET',f'/requests/{rid}/matches')
    assert status==200 and match['proposals'][0]['quantity']==30
    status,result=call('POST',f'/requests/{rid}/allocate',body={'lotId':lot,'quantity':30,'expectedVersion':1,'idempotencyKey':'test-key-12345'})
    assert status==201,result
    task=result['task']; delivery=result['delivery']
    assert call('POST',f"/tasks/{task['taskId']}/claim",'ava')[0]==200
    assert call('POST',f"/tasks/{task['taskId']}/claim",'raj')[0]==409
    assert call('POST',f"/tasks/{task['taskId']}/pickup",'ava')[0]==200
    assert call('POST',f"/deliveries/{delivery['deliveryId']}/transit",'ava')[0]==200
    assert call('POST',f"/deliveries/{delivery['deliveryId']}/complete",'ava')[0]==200
    assert call('POST',f"/deliveries/{delivery['deliveryId']}/confirm",'hope',{'acceptedQty':30})[0]==200
    assert call('GET','/ledger/verify')[1]['balanced']
    inventory=call('GET','/inventory')[1]['items'][0]
    assert (inventory['physicalQty'],inventory['reservedQty'],inventory['availableQty'])==(20,0,20)

def test_request_version_release_and_surplus(aws):
    lot=make_lot(); rid=make_request(quantity=40)
    status,result=call('POST',f'/requests/{rid}/allocate',body={'lotId':lot,'quantity':30,'expectedVersion':1,'idempotencyKey':'test-key-12345'})
    assert status==201,result
    assert call('PATCH',f'/requests/{rid}','hope',{'quantity':10,'expectedVersion':1,'idempotencyKey':'test-key-12345'})[0]==200
    assert call('PATCH',f'/requests/{rid}','hope',{'quantity':5,'expectedVersion':1,'idempotencyKey':'test-key-12345'})[0]==409
    allocation=result['allocation']['allocationId']
    assert call('POST',f'/allocations/{allocation}/release')[0]==200
    assert call('POST',f'/allocations/{allocation}/release')[0]==409
    assert call('GET','/ledger/verify')[1]['balanced']

def test_parallel_claim_exactly_one_winner(aws):
    lot=make_lot(); rid=make_request()
    _,result=call('POST',f'/requests/{rid}/allocate',body={'lotId':lot,'quantity':30,'expectedVersion':1,'idempotencyKey':'test-key-12345'})
    tid=result['task']['taskId']
    with ThreadPoolExecutor(max_workers=10) as pool:
        statuses=list(pool.map(lambda i:call('POST',f'/tasks/{tid}/claim','ava' if i%2==0 else 'raj')[0],range(50)))
    assert statuses.count(200)>=1
    owners=call('GET','/tasks')[1]['items']
    assert len(owners)==1 and owners[0]['volunteerId'] in ('VO-001','VO-002')
    assert call('GET','/ledger/verify')[1]['balanced']
