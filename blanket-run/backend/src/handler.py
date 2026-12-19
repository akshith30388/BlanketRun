"""Blanket Run HTTP API. Demo identity tokens are configured server side."""
import json
import logging
import math
import os
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Attr
from botocore.exceptions import ClientError

from src.seed import reset_demo_data, seed_demo_data

log = logging.getLogger(__name__)
log.setLevel(logging.INFO)
PREFIX = os.getenv('TABLE_PREFIX', 'blanket-run-')
ORIGIN = os.getenv('CORS_ORIGIN', 'http://localhost:5173')
_db = None


def db():
    global _db
    if _db is None:
        _db = boto3.resource('dynamodb')
    return _db


def table(name):
    return db().Table(PREFIX + name)


def now():
    return datetime.now(timezone.utc).isoformat()


def uid(prefix):
    return prefix + '-' + uuid.uuid4().hex[:12].upper()


def output(code, data):
    return {'statusCode': code, 'headers': {'content-type': 'application/json', 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': 'content-type,x-demo-token', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS'}, 'body': json.dumps(data, default=lambda x: int(x) if isinstance(x, Decimal) and x % 1 == 0 else float(x))}


class ApiError(Exception):
    def __init__(self, code, message):
        self.code, self.message = code, message


def require(condition, code=400, message='Invalid input'):
    if not condition:
        raise ApiError(code, message)


def integer(value, name, minimum=0):
    require(type(value) is int and value >= minimum, 400, f'{name} must be an integer of at least {minimum}')
    return value


def scan(name):
    result, kwargs = [], {}
    while True:
        page = table(name).scan(ConsistentRead=True, **kwargs)
        result.extend(page.get('Items', []))
        if 'LastEvaluatedKey' not in page:
            return result
        kwargs['ExclusiveStartKey'] = page['LastEvaluatedKey']


def get(name, key, value):
    item = table(name).get_item(Key={key: value}, ConsistentRead=True).get('Item')
    require(item is not None, 404, 'Record not found')
    return item


def actor(event):
    token = (event.get('headers') or {}).get('x-demo-token') or (event.get('headers') or {}).get('X-Demo-Token')
    identities = {'coordinator-demo': ('coordinator', 'CO-001'), 'shelter-hope-demo': ('shelter', 'SH-001'), 'shelter-haven-demo': ('shelter', 'SH-002'), 'volunteer-ava-demo': ('volunteer', 'VO-001'), 'volunteer-raj-demo': ('volunteer', 'VO-002')}
    require(token in identities, 401, 'Choose a demo identity')
    role, aid = identities[token]
    return {'role': role, 'id': aid}


def allow(a, *roles):
    require(a['role'] in roles, 403, 'This action is not available to your role')


def owned(a, shelter_id):
    require(a['role'] == 'coordinator' or a['id'] == shelter_id, 403, 'Record belongs to another shelter')


def event_record(kind, entity, actor_id, **extra):
    item = {'eventId': uid('EV'), 'eventType': kind, 'entityId': entity, 'actorId': actor_id, 'timestamp': now()}
    item.update(extra)
    table('audit-events').put_item(Item=item)


def conditional_error(exc):
    log.error('Conditional operation failed: %s', exc.response)
    code = exc.response.get('Error', {}).get('Code')
    if code in ('ConditionalCheckFailedException', 'TransactionCanceledException'):
        raise ApiError(409, 'State changed. Refresh and try again') from exc
    raise exc


def request_progress(request):
    rid = request['requestId']
    allocations = [x for x in scan('allocations') if x['requestId'] == rid]
    deliveries = [x for x in scan('deliveries') if x['requestId'] == rid and x.get('destinationShelterId') == request['shelterId']]
    accepted = sum(int(x.get('acceptedQty', 0)) for x in deliveries)
    moving = sum(int(x['quantity']) for x in deliveries if x['status'] in ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED_PENDING_CONFIRMATION', 'REDIRECT_PENDING', 'RETURN_PENDING'))
    reserved = sum(int(x['quantity']) for x in allocations if x['status'] == 'RESERVED')
    total = int(request['quantity'])
    unallocated = max(0, total - accepted - moving - reserved)
    surplus = max(0, accepted + moving - total)
    return {'requested': total, 'accepted': accepted, 'inTransit': moving, 'reserved': reserved, 'unallocated': unallocated, 'surplus': surplus, 'conservationTotal': accepted + moving + reserved + unallocated, 'allocations': allocations, 'deliveries': deliveries}


def inventory(a):
    allow(a, 'coordinator', 'shelter')
    return output(200, {'items': scan('inventory-lots')})


def donation(a, body):
    allow(a, 'coordinator')
    quantity = integer(body.get('quantity'), 'quantity', 1)
    require(body.get('itemType') in ('BLANKET', 'JACKET'), 400, 'Choose blanket or jacket')
    require(body.get('collectionPointId') in ('CP-001', 'CP-002'), 400, 'Unknown collection point')
    lot = {'lotId': uid('LOT'), 'collectionPointId': body['collectionPointId'], 'itemType': body['itemType'], 'registeredQty': quantity, 'physicalQty': 0, 'reservedQty': 0, 'availableQty': 0, 'condition': 'UNVERIFIED', 'status': 'REGISTERED', 'version': 1, 'createdAt': now()}
    table('inventory-lots').put_item(Item=lot)
    event_record('DONATION_REGISTERED', lot['lotId'], a['id'], quantity=quantity)
    return output(201, lot)


def verify(a, lot_id, body):
    allow(a, 'coordinator')
    qty = integer(body.get('quantity'), 'quantity', 1)
    require(body.get('condition') in ('GOOD', 'FAIR'), 400, 'Condition must be GOOD or FAIR')
    try:
        result = table('inventory-lots').update_item(Key={'lotId': lot_id}, ConditionExpression=Attr('status').eq('REGISTERED'), UpdateExpression='SET physicalQty=:q, availableQty=:q, #condition=:c, #status=:s, verifiedAt=:t ADD version :one', ExpressionAttributeNames={'#condition': 'condition', '#status': 'status'}, ExpressionAttributeValues={':q': qty, ':c': body['condition'], ':s': 'VERIFIED', ':t': now(), ':one': 1}, ReturnValues='ALL_NEW')
    except ClientError as exc:
        conditional_error(exc)
    event_record('DONATION_VERIFIED', lot_id, a['id'], quantity=qty)
    return output(200, result['Attributes'])


def create_request(a, body):
    allow(a, 'shelter')
    qty = integer(body.get('quantity'), 'quantity', 1)
    require(body.get('itemType') in ('BLANKET', 'JACKET'), 400, 'Choose blanket or jacket')
    require(body.get('priority', 'NORMAL') in ('NORMAL', 'URGENT'), 400, 'Invalid priority')
    item = {'requestId': uid('REQ'), 'shelterId': a['id'], 'itemType': body['itemType'], 'quantity': qty, 'priority': body.get('priority', 'NORMAL'), 'deadline': str(body.get('deadline', '')), 'notes': str(body.get('notes', ''))[:500], 'status': 'ACTIVE', 'version': 1, 'createdAt': now(), 'updatedAt': now()}
    table('shelter-requests').put_item(Item=item)
    event_record('REQUEST_CREATED', item['requestId'], a['id'], quantity=qty)
    return output(201, item)


def list_requests(a):
    allow(a, 'coordinator', 'shelter')
    items = scan('shelter-requests')
    if a['role'] == 'shelter':
        items = [x for x in items if x['shelterId'] == a['id']]
    return output(200, {'items': [{**x, 'progress': request_progress(x)} for x in items]})


def edit_request(a, rid, body):
    request = get('shelter-requests', 'requestId', rid)
    owned(a, request['shelterId'])
    qty = integer(body.get('quantity'), 'quantity', 0)
    version = integer(body.get('expectedVersion'), 'expectedVersion', 1)
    require(version == int(request['version']), 409, 'Request changed. Refresh and retry')
    try:
        result = table('shelter-requests').update_item(Key={'requestId': rid}, ConditionExpression=Attr('version').eq(version), UpdateExpression='SET quantity=:q, updatedAt=:t ADD version :one', ExpressionAttributeValues={':q': qty, ':t': now(), ':one': 1}, ReturnValues='ALL_NEW')
    except ClientError as exc:
        conditional_error(exc)
    changed = result['Attributes']
    progress = request_progress(changed)
    event_record('REQUEST_CHANGED', rid, a['id'], oldQuantity=request['quantity'], quantity=qty, version=changed['version'], surplus=progress['surplus'])
    return output(200, {**changed, 'progress': progress, 'needsCoordinatorResolution': progress['surplus'] > 0 or progress['reserved'] > max(0, qty - progress['accepted'] - progress['inTransit'])})


def matches(a, rid):
    allow(a, 'coordinator')
    request = get('shelter-requests', 'requestId', rid)
    progress = request_progress(request)
    remaining = max(0, int(request['quantity']) - progress['accepted'] - progress['inTransit'] - progress['reserved'])
    distances = {'SH-001': {'CP-001': 3, 'CP-002': 7}, 'SH-002': {'CP-001': 8, 'CP-002': 4}}
    lots = sorted((x for x in scan('inventory-lots') if x['status'] == 'VERIFIED' and x['itemType'] == request['itemType'] and int(x['availableQty']) > 0 and x['condition'] in ('GOOD', 'FAIR')), key=lambda x: (distances[request['shelterId']][x['collectionPointId']], x['lotId']))
    proposals = []
    for lot in lots:
        qty = min(remaining, int(lot['availableQty']))
        if qty:
            proposals.append({'lotId': lot['lotId'], 'quantity': qty, 'distanceKm': distances[request['shelterId']][lot['collectionPointId']], 'distanceSource': 'synthetic demo locations'})
            remaining -= qty
    return output(200, {'requestId': rid, 'proposals': proposals, 'unmatchedQty': remaining})


def allocate(a, rid, body):
    allow(a, 'coordinator')
    key = body.get('idempotencyKey')
    require(isinstance(key, str) and 8 <= len(key) <= 100, 400, 'An idempotency key is required')
    stable_id = uuid.uuid5(uuid.NAMESPACE_URL, 'blanket-run-allocation:' + key).hex[:12].upper()
    allocation_id, task_id, delivery_id = ('AL-' + stable_id, 'TASK-' + stable_id, 'DEL-' + stable_id)
    existing = table('allocations').get_item(Key={'allocationId': allocation_id}, ConsistentRead=True).get('Item')
    if existing:
        require(existing['requestId'] == rid and existing['lotId'] == body.get('lotId') and int(existing['quantity']) == body.get('quantity'), 409, 'Idempotency key was used for a different allocation')
        return output(200, {'allocation': existing, 'task': get('pickup-tasks', 'taskId', task_id), 'delivery': get('deliveries', 'deliveryId', delivery_id)})
    request = get('shelter-requests', 'requestId', rid)
    lot = get('inventory-lots', 'lotId', body.get('lotId'))
    qty = integer(body.get('quantity'), 'quantity', 1)
    require(request['itemType'] == lot['itemType'], 422, 'Item types differ')
    require(int(request['version']) == body.get('expectedVersion'), 409, 'Request changed')
    progress = request_progress(request)
    require(qty <= max(0, int(request['quantity']) - progress['accepted'] - progress['inTransit'] - progress['reserved']), 409, 'Quantity exceeds remaining need')
    timestamp = now()
    allocation = {'allocationId': allocation_id, 'requestId': rid, 'requestVersion': request['version'], 'lotId': lot['lotId'], 'itemType': lot['itemType'], 'quantity': qty, 'status': 'RESERVED', 'createdAt': timestamp}
    task = {'taskId': task_id, 'allocationId': allocation_id, 'deliveryId': delivery_id, 'requestId': rid, 'lotId': lot['lotId'], 'collectionPointId': lot['collectionPointId'], 'shelterId': request['shelterId'], 'quantity': qty, 'status': 'AVAILABLE', 'createdAt': timestamp}
    delivery = {'deliveryId': delivery_id, 'taskId': task_id, 'requestId': rid, 'sourceCollectionPointId': lot['collectionPointId'], 'destinationShelterId': request['shelterId'], 'quantity': qty, 'status': 'PENDING_PICKUP', 'createdAt': timestamp}
    def wire(item): return item
    try:
        db().meta.client.transact_write_items(TransactItems=[
            {'Update': {'TableName': PREFIX+'inventory-lots', 'Key': wire({'lotId': lot['lotId']}), 'ConditionExpression': '#s = :verified AND availableQty >= :q', 'UpdateExpression': 'SET availableQty=availableQty-:q, reservedQty=reservedQty+:q ADD version :one', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': wire({':verified': 'VERIFIED', ':q': qty, ':one': 1})}},
            {'ConditionCheck': {'TableName': PREFIX+'shelter-requests', 'Key': wire({'requestId': rid}), 'ConditionExpression': 'version = :v', 'ExpressionAttributeValues': wire({':v': request['version']})}},
            *[{'Put': {'TableName': PREFIX+name, 'Item': wire(item), 'ConditionExpression': 'attribute_not_exists('+key+')'}} for name, item, key in [('allocations', allocation, 'allocationId'), ('pickup-tasks', task, 'taskId'), ('deliveries', delivery, 'deliveryId')]],
            {'Put': {'TableName': PREFIX+'audit-events', 'Item': wire({'eventId': uid('EV'), 'eventType': 'STOCK_ALLOCATED', 'entityId': lot['lotId'], 'actorId': a['id'], 'quantity': qty, 'requestId': rid, 'timestamp': timestamp})}}
        ])
    except ClientError as exc:
        conditional_error(exc)
    return output(201, {'allocation': allocation, 'task': task, 'delivery': delivery})


def tasks(a):
    allow(a, 'coordinator', 'volunteer')
    items = scan('pickup-tasks')
    if a['role'] == 'volunteer':
        items = [x for x in items if x['status'] == 'AVAILABLE' or x.get('volunteerId') == a['id']]
    return output(200, {'items': items})


def list_deliveries(a):
    allow(a, 'coordinator', 'shelter', 'volunteer')
    items = scan('deliveries')
    if a['role'] == 'shelter':
        items = [x for x in items if x['destinationShelterId'] == a['id']]
    if a['role'] == 'volunteer':
        items = [x for x in items if x.get('volunteerId') == a['id']]
    return output(200, {'items': items})


def claim(a, tid):
    allow(a, 'volunteer')
    task = get('pickup-tasks', 'taskId', tid)
    if task.get('volunteerId') == a['id'] and task['status'] == 'CLAIMED':
        return output(200, task)
    try:
        result = table('pickup-tasks').update_item(Key={'taskId': tid}, ConditionExpression=Attr('status').eq('AVAILABLE'), UpdateExpression='SET #s=:claimed, volunteerId=:v, claimedAt=:t', ExpressionAttributeNames={'#s': 'status'}, ExpressionAttributeValues={':claimed': 'CLAIMED', ':v': a['id'], ':t': now()}, ReturnValues='ALL_NEW')
    except ClientError as exc:
        conditional_error(exc)
    event_record('TASK_CLAIMED', tid, a['id'])
    return output(200, result['Attributes'])


def pickup(a, tid):
    allow(a, 'volunteer')
    task = get('pickup-tasks', 'taskId', tid)
    require(task.get('volunteerId') == a['id'], 403, 'Task belongs to another volunteer')
    if task['status'] == 'PICKED_UP':
        return output(200, task)
    require(task['status'] == 'CLAIMED', 409, 'Task is not claimed')
    allocation = get('allocations', 'allocationId', task['allocationId'])
    qty = int(task['quantity'])
    def w(item): return item
    try:
        db().meta.client.transact_write_items(TransactItems=[
            {'Update': {'TableName': PREFIX+'pickup-tasks', 'Key': w({'taskId': tid}), 'ConditionExpression': '#s=:claimed AND volunteerId=:v', 'UpdateExpression': 'SET #s=:picked, pickedUpAt=:t', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': w({':claimed': 'CLAIMED', ':picked': 'PICKED_UP', ':v': a['id'], ':t': now()})}},
            {'Update': {'TableName': PREFIX+'inventory-lots', 'Key': w({'lotId': task['lotId']}), 'ConditionExpression': 'reservedQty >= :q AND physicalQty >= :q', 'UpdateExpression': 'SET reservedQty=reservedQty-:q, physicalQty=physicalQty-:q ADD version :one', 'ExpressionAttributeValues': w({':q': qty, ':one': 1})}},
            {'Update': {'TableName': PREFIX+'allocations', 'Key': w({'allocationId': allocation['allocationId']}), 'ConditionExpression': '#s=:reserved', 'UpdateExpression': 'SET #s=:picked', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': w({':reserved': 'RESERVED', ':picked': 'PICKED_UP'})}},
            {'Update': {'TableName': PREFIX+'deliveries', 'Key': w({'deliveryId': task['deliveryId']}), 'ConditionExpression': '#s=:pending', 'UpdateExpression': 'SET #s=:picked, volunteerId=:v, pickedUpAt=:t', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': w({':pending': 'PENDING_PICKUP', ':picked': 'PICKED_UP', ':v': a['id'], ':t': now()})}}
        ])
    except ClientError as exc:
        conditional_error(exc)
    event_record('STOCK_PICKED_UP', task['lotId'], a['id'], quantity=qty, taskId=tid)
    return output(200, get('pickup-tasks', 'taskId', tid))


def transition(a, did, action, body):
    delivery = get('deliveries', 'deliveryId', did)
    states = {'transit': (('PICKED_UP',), 'IN_TRANSIT'), 'complete': (('IN_TRANSIT',), 'DELIVERED_PENDING_CONFIRMATION'), 'redirect': (('IN_TRANSIT',), 'IN_TRANSIT'), 'confirm': (('DELIVERED_PENDING_CONFIRMATION',), 'ACCEPTED')}
    require(action in states, 404, 'Unknown action')
    allowed, target = states[action]
    if action in ('transit', 'complete'):
        allow(a, 'volunteer')
        require(delivery.get('volunteerId') == a['id'], 403, 'Delivery belongs to another volunteer')
    elif action == 'redirect':
        allow(a, 'coordinator')
        new_shelter = body.get('shelterId')
        require(new_shelter in ('SH-001', 'SH-002') and new_shelter != delivery['destinationShelterId'], 400, 'Choose another shelter')
        orig_request = get('shelter-requests', 'requestId', delivery['requestId'])
        compatible = sorted(
            [
                r for r in scan('shelter-requests')
                if r['shelterId'] == new_shelter
                and r['itemType'] == orig_request['itemType']
                and r['status'] == 'ACTIVE'
                and int(r['quantity']) - request_progress(r)['accepted'] - request_progress(r)['inTransit'] >= int(delivery['quantity'])
            ],
            key=lambda r: (0 if r.get('priority') == 'URGENT' else 1, r.get('createdAt', ''), r['requestId']),
        )
        require(compatible, 409, 'Destination has no compatible outstanding need')
        dest_request = compatible[0]
        if body.get('destinationRequestId'):
            matched = next((r for r in compatible if r['requestId'] == body['destinationRequestId']), None)
            require(matched is not None, 409, 'Specified destination request is not compatible')
            dest_request = matched
    else:
        allow(a, 'shelter')
        require(delivery['destinationShelterId'] == a['id'], 403, 'Delivery belongs to another shelter')
        integer(body.get('acceptedQty'), 'acceptedQty', 0)
        require(body['acceptedQty'] <= delivery['quantity'], 422, 'Accepted quantity exceeds delivery')
    if delivery['status'] == target and action != 'redirect':
        return output(200, delivery)
    require(delivery['status'] in allowed, 409, 'Invalid delivery transition')
    updates = {'#s': 'status'}
    values = {':new': target, ':t': now()}
    expression = 'SET #s=:new, updatedAt=:t'
    event_extra = {}
    if action == 'redirect':
        expression += ', destinationShelterId=:dest, originalShelterId=:original, requestId=:destReq, originalRequestId=:origReq'
        values.update({
            ':dest': new_shelter,
            ':original': delivery.get('originalShelterId', delivery['destinationShelterId']),
            ':destReq': dest_request['requestId'],
            ':origReq': delivery.get('originalRequestId', delivery['requestId']),
        })
        event_extra = {
            'fromShelterId': delivery['destinationShelterId'],
            'toShelterId': new_shelter,
            'fromRequestId': delivery['requestId'],
            'toRequestId': dest_request['requestId'],
        }
    if action == 'confirm':
        expression += ', acceptedQty=:accepted, confirmedAt=:t'
        values[':accepted'] = body['acceptedQty']
    try:
        result = table('deliveries').update_item(Key={'deliveryId': did}, ConditionExpression=Attr('status').eq(delivery['status']) & Attr('updatedAt').eq(delivery.get('updatedAt')) if 'updatedAt' in delivery else Attr('status').eq(delivery['status']) & Attr('updatedAt').not_exists(), UpdateExpression=expression, ExpressionAttributeNames=updates, ExpressionAttributeValues=values, ReturnValues='ALL_NEW')
    except ClientError as exc:
        conditional_error(exc)
    event_record('DELIVERY_' + action.upper(), did, a['id'], quantity=delivery['quantity'], **event_extra)
    return output(200, result['Attributes'])


def initiate_return(a, did, body):
    allow(a, 'coordinator', 'volunteer')
    delivery = get('deliveries', 'deliveryId', did)
    if a['role'] == 'volunteer':
        require(delivery.get('volunteerId') == a['id'], 403, 'Delivery belongs to another volunteer')
    if delivery['status'] == 'RETURN_PENDING':
        return output(200, delivery)
    require(delivery['status'] in ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED_PENDING_CONFIRMATION'), 409, 'Delivery cannot be returned from current status')
    reason = str(body.get('reason', 'Returned to collection point'))[:300]
    timestamp = now()
    cond = (Attr('status').eq(delivery['status']) & Attr('updatedAt').eq(delivery.get('updatedAt'))) if 'updatedAt' in delivery else (Attr('status').eq(delivery['status']) & Attr('updatedAt').not_exists())
    try:
        result = table('deliveries').update_item(
            Key={'deliveryId': did},
            ConditionExpression=cond,
            UpdateExpression='SET #s=:pending, returnReason=:r, returnInitiatedAt=:t, returnInitiatedBy=:by, updatedAt=:t',
            ExpressionAttributeNames={'#s': 'status'},
            ExpressionAttributeValues={':pending': 'RETURN_PENDING', ':r': reason, ':t': timestamp, ':by': a['id']},
            ReturnValues='ALL_NEW',
        )
    except ClientError as exc:
        conditional_error(exc)
    event_record('DELIVERY_RETURN_INITIATED', did, a['id'], quantity=delivery['quantity'], reason=reason)
    return output(200, result['Attributes'])


def verify_return(a, did, body):
    allow(a, 'coordinator')
    delivery = get('deliveries', 'deliveryId', did)
    require(delivery['status'] == 'RETURN_PENDING', 409, 'Delivery is not pending physical return verification')
    returned_qty = integer(body.get('returnedQty'), 'returnedQty', 0)
    require(returned_qty <= int(delivery['quantity']), 422, 'Returned quantity exceeds delivery')
    condition = body.get('condition')
    require(condition in ('GOOD', 'FAIR', 'DAMAGED'), 400, 'Condition must be GOOD, FAIR, or DAMAGED')
    restored_qty = returned_qty if condition in ('GOOD', 'FAIR') else 0

    task = get('pickup-tasks', 'taskId', delivery['taskId'])
    allocation_id = task['allocationId']
    lot_id = task['lotId']
    timestamp = now()

    transact_items = [
        {
            'Update': {
                'TableName': PREFIX + 'deliveries',
                'Key': {'deliveryId': did},
                'ConditionExpression': '#s = :pending',
                'UpdateExpression': 'SET #s=:returned, returnedQty=:rq, restoredQty=:rs, returnCondition=:c, returnVerifiedAt=:t, returnVerifiedBy=:by, updatedAt=:t',
                'ExpressionAttributeNames': {'#s': 'status'},
                'ExpressionAttributeValues': {
                    ':pending': 'RETURN_PENDING',
                    ':returned': 'RETURNED',
                    ':rq': returned_qty,
                    ':rs': restored_qty,
                    ':c': condition,
                    ':t': timestamp,
                    ':by': a['id'],
                },
            }
        },
        {
            'Update': {
                'TableName': PREFIX + 'allocations',
                'Key': {'allocationId': allocation_id},
                'ConditionExpression': '#s = :picked',
                'UpdateExpression': 'SET #s=:returned',
                'ExpressionAttributeNames': {'#s': 'status'},
                'ExpressionAttributeValues': {':picked': 'PICKED_UP', ':returned': 'RETURNED'},
            }
        },
        {
            'Put': {
                'TableName': PREFIX + 'audit-events',
                'Item': {
                    'eventId': uid('EV'),
                    'eventType': 'RETURN_VERIFIED',
                    'entityId': did,
                    'actorId': a['id'],
                    'lotId': lot_id,
                    'returnedQty': returned_qty,
                    'restoredQty': restored_qty,
                    'condition': condition,
                    'timestamp': timestamp,
                },
            }
        },
    ]

    if restored_qty > 0:
        transact_items.append(
            {
                'Update': {
                    'TableName': PREFIX + 'inventory-lots',
                    'Key': {'lotId': lot_id},
                    'ConditionExpression': 'attribute_exists(lotId)',
                    'UpdateExpression': 'SET physicalQty=physicalQty+:q, availableQty=availableQty+:q ADD version :one',
                    'ExpressionAttributeValues': {':q': restored_qty, ':one': 1},
                }
            }
        )

    try:
        db().meta.client.transact_write_items(TransactItems=transact_items)
    except ClientError as exc:
        conditional_error(exc)

    return output(200, get('deliveries', 'deliveryId', did))


def release(a, allocation_id):
    allow(a, 'coordinator')
    allocation = get('allocations', 'allocationId', allocation_id)
    task = next((x for x in scan('pickup-tasks') if x['allocationId'] == allocation_id), None)
    require(task is not None, 404, 'Task not found')
    require(task['status'] in ('AVAILABLE', 'CLAIMED'), 409, 'Picked up goods cannot be released')
    qty = int(allocation['quantity'])
    def w(item): return item
    try:
        db().meta.client.transact_write_items(TransactItems=[
            {'Update': {'TableName': PREFIX+'allocations', 'Key': w({'allocationId': allocation_id}), 'ConditionExpression': '#s=:reserved', 'UpdateExpression': 'SET #s=:released', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': w({':reserved': 'RESERVED', ':released': 'RELEASED'})}},
            {'Update': {'TableName': PREFIX+'pickup-tasks', 'Key': w({'taskId': task['taskId']}), 'ConditionExpression': '#s=:old', 'UpdateExpression': 'SET #s=:cancelled', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': w({':old': task['status'], ':cancelled': 'CANCELLED'})}},
            {'Update': {'TableName': PREFIX+'inventory-lots', 'Key': w({'lotId': allocation['lotId']}), 'ConditionExpression': 'reservedQty >= :q', 'UpdateExpression': 'SET reservedQty=reservedQty-:q, availableQty=availableQty+:q ADD version :one', 'ExpressionAttributeValues': w({':q': qty, ':one': 1})}},
            {'Update': {'TableName': PREFIX+'deliveries', 'Key': w({'deliveryId': task['deliveryId']}), 'ConditionExpression': '#s=:pending', 'UpdateExpression': 'SET #s=:cancelled', 'ExpressionAttributeNames': {'#s': 'status'}, 'ExpressionAttributeValues': w({':pending': 'PENDING_PICKUP', ':cancelled': 'CANCELLED'})}}
        ])
    except ClientError as exc:
        conditional_error(exc)
    event_record('RESERVATION_RELEASED', allocation['lotId'], a['id'], quantity=qty)
    return output(200, {'released': allocation_id})


def ledger(a):
    allow(a, 'coordinator')
    errors = []
    for lot in scan('inventory-lots'):
        p, r, available = (int(lot[k]) for k in ('physicalQty', 'reservedQty', 'availableQty'))
        if min(p, r, available) < 0 or available != p-r:
            errors.append({'lotId': lot['lotId'], 'reason': 'Inventory quantities do not balance'})
    for request in scan('shelter-requests'):
        progress = request_progress(request)
        if progress['surplus'] == 0 and progress['conservationTotal'] != progress['requested']:
            errors.append({'requestId': request['requestId'], 'reason': 'Request quantities do not balance'})
    return output(200, {'balanced': not errors, 'errors': errors})


def require_demo_mode():
    require(os.getenv('DEMO_MODE', 'false').lower() == 'true', 403, 'Demo endpoints are disabled')


def demo_seed(a):
    require_demo_mode()
    allow(a, 'coordinator')
    result = seed_demo_data(table, a['id'])
    return output(200, {'seeded': True, **result})


def demo_reset(a, body):
    require_demo_mode()
    allow(a, 'coordinator')
    require(body.get('confirm') is True, 400, 'Confirmation flag confirm=true is required')
    result = reset_demo_data(table, scan, a['id'])
    return output(200, {'reset': True, **result})


def dashboard(a):
    allow(a, 'coordinator')
    lots, requests, tasks, deliveries = (scan(x) for x in ('inventory-lots', 'shelter-requests', 'pickup-tasks', 'deliveries'))
    return output(200, {'inventory': {'blankets': sum(int(x['availableQty']) for x in lots if x['itemType'] == 'BLANKET'), 'jackets': sum(int(x['availableQty']) for x in lots if x['itemType'] == 'JACKET'), 'available': sum(int(x['availableQty']) for x in lots), 'reserved': sum(int(x['reservedQty']) for x in lots)}, 'activeRequests': sum(x['status'] == 'ACTIVE' for x in requests), 'availableTasks': sum(x['status'] == 'AVAILABLE' for x in tasks), 'inTransitDeliveries': sum(x['status'] == 'IN_TRANSIT' for x in deliveries), 'source': 'dynamodb'})


def normalize_path(event):
    path = event.get('rawPath') or '/'
    stage = (event.get('requestContext') or {}).get('stage')
    if stage and stage != '$default':
        prefix = '/' + stage.strip('/')
        if path == prefix:
            return '/'
        if path.startswith(prefix + '/'):
            return path[len(prefix):]
    return path


def route(event):
    method = event.get('requestContext', {}).get('http', {}).get('method', 'GET')
    path = normalize_path(event)
    if method == 'OPTIONS': return output(204, {})
    if method == 'GET' and path == '/health':
        return output(200, {
            'status': 'ok',
            'service': 'blanket-run-api',
            'demoMode': os.getenv('DEMO_MODE', 'false').lower() == 'true',
            'timestamp': now(),
        })
    a = actor(event)
    body = json.loads(event.get('body') or '{}') if method in ('POST', 'PATCH') else {}
    if method == 'GET' and path == '/dashboard': return dashboard(a)
    if method == 'GET' and path == '/inventory': return inventory(a)
    if method == 'POST' and path == '/donations': return donation(a, body)
    if method == 'GET' and path == '/requests': return list_requests(a)
    if method == 'POST' and path == '/requests': return create_request(a, body)
    if method == 'GET' and path == '/tasks': return tasks(a)
    if method == 'GET' and path == '/deliveries': return list_deliveries(a)
    if method == 'GET' and path == '/events':
        allow(a, 'coordinator')
        return output(200, {'items': sorted(scan('audit-events'), key=lambda x: x['timestamp'], reverse=True)})
    if method == 'GET' and path == '/ledger/verify': return ledger(a)
    if method == 'POST' and path == '/demo/seed': return demo_seed(a)
    if method == 'POST' and path == '/demo/reset': return demo_reset(a, body)
    match = re.fullmatch(r'/donations/([^/]+)/verify', path)
    if method == 'POST' and match: return verify(a, match[1], body)
    match = re.fullmatch(r'/requests/([^/]+)/matches', path)
    if method == 'GET' and match: return matches(a, match[1])
    match = re.fullmatch(r'/requests/([^/]+)/allocate', path)
    if method == 'POST' and match: return allocate(a, match[1], body)
    match = re.fullmatch(r'/requests/([^/]+)', path)
    if method == 'PATCH' and match: return edit_request(a, match[1], body)
    match = re.fullmatch(r'/allocations/([^/]+)/release', path)
    if method == 'POST' and match: return release(a, match[1])
    match = re.fullmatch(r'/tasks/([^/]+)/(claim|pickup)', path)
    if method == 'POST' and match: return claim(a, match[1]) if match[2] == 'claim' else pickup(a, match[1])
    match = re.fullmatch(r'/deliveries/([^/]+)/return/verify', path)
    if method == 'POST' and match: return verify_return(a, match[1], body)
    match = re.fullmatch(r'/deliveries/([^/]+)/return', path)
    if method == 'POST' and match: return initiate_return(a, match[1], body)
    match = re.fullmatch(r'/deliveries/([^/]+)/(transit|complete|confirm|redirect)', path)
    if method == 'POST' and match: return transition(a, match[1], match[2], body)
    raise ApiError(404, 'Route not found')


def handler(event, context):
    try:
        return route(event)
    except ApiError as exc:
        return output(exc.code, {'error': exc.message})
    except (ValueError, TypeError, json.JSONDecodeError):
        return output(400, {'error': 'Invalid JSON or input'})
    except ClientError:
        log.exception('DynamoDB request failed')
        return output(503, {'error': 'Data service unavailable'})
