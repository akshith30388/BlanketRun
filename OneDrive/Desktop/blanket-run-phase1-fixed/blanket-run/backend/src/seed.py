"""Deterministic, idempotent synthetic seed data and safe demo reset for Blanket Run."""
from datetime import datetime, timezone

SEED_TIMESTAMP = '2026-12-01T09:00:00+00:00'

DEMO_TABLES = (
    ('inventory-lots', 'lotId'),
    ('shelter-requests', 'requestId'),
    ('pickup-tasks', 'taskId'),
    ('deliveries', 'deliveryId'),
    ('allocations', 'allocationId'),
    ('audit-events', 'eventId'),
)

SEED_LOTS = [
    {
        'lotId': 'LOT-DEMO-001',
        'collectionPointId': 'CP-001',
        'itemType': 'BLANKET',
        'registeredQty': 60,
        'physicalQty': 60,
        'reservedQty': 0,
        'availableQty': 60,
        'condition': 'GOOD',
        'status': 'VERIFIED',
        'version': 1,
        'createdAt': SEED_TIMESTAMP,
        'verifiedAt': SEED_TIMESTAMP,
    },
    {
        'lotId': 'LOT-DEMO-002',
        'collectionPointId': 'CP-002',
        'itemType': 'BLANKET',
        'registeredQty': 40,
        'physicalQty': 40,
        'reservedQty': 0,
        'availableQty': 40,
        'condition': 'GOOD',
        'status': 'VERIFIED',
        'version': 1,
        'createdAt': SEED_TIMESTAMP,
        'verifiedAt': SEED_TIMESTAMP,
    },
    {
        'lotId': 'LOT-DEMO-003',
        'collectionPointId': 'CP-001',
        'itemType': 'JACKET',
        'registeredQty': 35,
        'physicalQty': 35,
        'reservedQty': 0,
        'availableQty': 35,
        'condition': 'FAIR',
        'status': 'VERIFIED',
        'version': 1,
        'createdAt': SEED_TIMESTAMP,
        'verifiedAt': SEED_TIMESTAMP,
    },
]

SEED_REQUESTS = [
    {
        'requestId': 'REQ-DEMO-001',
        'shelterId': 'SH-001',
        'itemType': 'BLANKET',
        'quantity': 40,
        'priority': 'URGENT',
        'deadline': '2026-12-20',
        'notes': 'Synthetic demo request: overnight cold snap shelter demand.',
        'status': 'ACTIVE',
        'version': 1,
        'createdAt': SEED_TIMESTAMP,
        'updatedAt': SEED_TIMESTAMP,
    },
    {
        'requestId': 'REQ-DEMO-002',
        'shelterId': 'SH-002',
        'itemType': 'JACKET',
        'quantity': 20,
        'priority': 'NORMAL',
        'deadline': '2026-12-22',
        'notes': 'Synthetic demo request: evening outerwear distribution.',
        'status': 'ACTIVE',
        'version': 1,
        'createdAt': SEED_TIMESTAMP,
        'updatedAt': SEED_TIMESTAMP,
    },
]

SEED_EVENTS = [
    {
        'eventId': 'EV-DEMO-001',
        'eventType': 'DONATION_VERIFIED',
        'entityId': 'LOT-DEMO-001',
        'actorId': 'CO-001',
        'quantity': 60,
        'timestamp': SEED_TIMESTAMP,
    },
    {
        'eventId': 'EV-DEMO-002',
        'eventType': 'DONATION_VERIFIED',
        'entityId': 'LOT-DEMO-002',
        'actorId': 'CO-001',
        'quantity': 40,
        'timestamp': SEED_TIMESTAMP,
    },
    {
        'eventId': 'EV-DEMO-003',
        'eventType': 'DONATION_VERIFIED',
        'entityId': 'LOT-DEMO-003',
        'actorId': 'CO-001',
        'quantity': 35,
        'timestamp': SEED_TIMESTAMP,
    },
    {
        'eventId': 'EV-DEMO-004',
        'eventType': 'REQUEST_CREATED',
        'entityId': 'REQ-DEMO-001',
        'actorId': 'SH-001',
        'quantity': 40,
        'timestamp': SEED_TIMESTAMP,
    },
    {
        'eventId': 'EV-DEMO-005',
        'eventType': 'REQUEST_CREATED',
        'entityId': 'REQ-DEMO-002',
        'actorId': 'SH-002',
        'quantity': 20,
        'timestamp': SEED_TIMESTAMP,
    },
]


def _put_if_absent(table_obj, key_name, item):
    try:
        table_obj.put_item(Item=item, ConditionExpression=f'attribute_not_exists({key_name})')
        return True
    except table_obj.meta.client.exceptions.ConditionalCheckFailedException:
        return False


def seed_demo_data(table_fn, actor_id):
    """Idempotently seed synthetic demo lots, requests, and audit events."""
    created = {'lots': 0, 'requests': 0, 'events': 0}
    skipped = {'lots': 0, 'requests': 0, 'events': 0}

    for lot in SEED_LOTS:
        if _put_if_absent(table_fn('inventory-lots'), 'lotId', dict(lot)):
            created['lots'] += 1
        else:
            skipped['lots'] += 1

    for req in SEED_REQUESTS:
        if _put_if_absent(table_fn('shelter-requests'), 'requestId', dict(req)):
            created['requests'] += 1
        else:
            skipped['requests'] += 1

    for ev in SEED_EVENTS:
        if _put_if_absent(table_fn('audit-events'), 'eventId', dict(ev)):
            created['events'] += 1
        else:
            skipped['events'] += 1

    if any(created.values()):
        table_fn('audit-events').put_item(
            Item={
                'eventId': f'EV-SEED-{datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")}',
                'eventType': 'DEMO_SEEDED',
                'entityId': 'DEMO',
                'actorId': actor_id,
                'timestamp': datetime.now(timezone.utc).isoformat(),
            }
        )

    return {'created': created, 'skipped': skipped}


def reset_demo_data(table_fn, scan_fn, actor_id):
    """Delete all items across demo tables and record a DEMO_RESET audit event."""
    deleted = {}
    for table_name, key_name in DEMO_TABLES:
        items = scan_fn(table_name)
        tbl = table_fn(table_name)
        count = 0
        for item in items:
            tbl.delete_item(Key={key_name: item[key_name]})
            count += 1
        deleted[table_name] = count

    table_fn('audit-events').put_item(
        Item={
            'eventId': f'EV-RESET-{datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")}',
            'eventType': 'DEMO_RESET',
            'entityId': 'DEMO',
            'actorId': actor_id,
            'timestamp': datetime.now(timezone.utc).isoformat(),
        }
    )
    return {'deleted': deleted}
