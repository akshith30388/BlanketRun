"""Local, in-memory demo API using the production Lambda handler and Moto DynamoDB."""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

import boto3
from moto import mock_aws
from src import handler as api

TABLES = {'inventory-lots': 'lotId', 'shelter-requests': 'requestId', 'pickup-tasks': 'taskId', 'deliveries': 'deliveryId', 'allocations': 'allocationId', 'audit-events': 'eventId', 'organization-mappings': 'userSub'}


class RequestHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self): self.respond()
    def do_GET(self): self.respond()
    def do_POST(self): self.respond()
    def do_PATCH(self): self.respond()

    def respond(self):
        length = int(self.headers.get('content-length', 0))
        body = self.rfile.read(length).decode('utf-8') if length else None
        event = {'rawPath': urlsplit(self.path).path, 'requestContext': {'http': {'method': self.command}}, 'headers': {k.lower(): v for k, v in self.headers.items()}, 'body': body}
        result = api.handler(event, None)
        payload = result.get('body', '').encode('utf-8')
        self.send_response(result['statusCode'])
        for key, value in result.get('headers', {}).items(): self.send_header(key, value)
        self.send_header('content-length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def main():
    os.environ.setdefault('AWS_DEFAULT_REGION', 'ap-south-1')
    os.environ.setdefault('DEMO_MODE', 'true')
    os.environ.setdefault('ENVIRONMENT_NAME', 'demo')
    with mock_aws():
        client = boto3.client('dynamodb', region_name='ap-south-1')
        for name, key in TABLES.items():
            client.create_table(TableName='blanket-run-' + name, KeySchema=[{'AttributeName': key, 'KeyType': 'HASH'}], AttributeDefinitions=[{'AttributeName': key, 'AttributeType': 'S'}], BillingMode='PAY_PER_REQUEST')
        print('Blanket Run local demo API: http://127.0.0.1:8765', flush=True)
        print('Data is synthetic and resets when the server stops.', flush=True)
        ThreadingHTTPServer(('127.0.0.1', 8765), RequestHandler).serve_forever()


if __name__ == '__main__': main()

