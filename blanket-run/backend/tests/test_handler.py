import json
from src.handler import handler

def event(method="GET", path="/health"):
    return {"requestContext": {"http": {"method": method}}, "rawPath": path}

def test_health_route():
    result = handler(event(), None)
    assert result["statusCode"] == 200
    body = json.loads(result["body"])
    assert body["status"] == "ok"
    assert body["service"] == "blanket-run-api"

def test_unknown_route():
    request = event(path="/missing")
    request["headers"] = {"x-demo-token": "coordinator-demo"}
    result = handler(request, None)
    assert result["statusCode"] == 404
    assert json.loads(result["body"])["error"] == "Route not found"
