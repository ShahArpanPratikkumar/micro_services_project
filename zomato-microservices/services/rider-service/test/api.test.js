const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const { pool } = require("../src/config/db");
const {
  cancelDelivery,
  createDeliveryFromOrder
} = require("../src/services/deliveryService");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  await pool.end();
});

const request = (path, method, body) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers:
      body === undefined
        ? {}
        : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

test("health endpoint returns service status", async () => {
  const response = await request("/health", "GET");

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    service: "rider-service",
    status: "OK"
  });
});

test("rider creation rejects missing request data", async () => {
  const response = await request("/api/riders", "POST");

  assert.equal(response.status, 400);
});

test("availability rejects an invalid rider ID", async () => {
  const response = await request(
    "/api/riders/invalid/availability",
    "PATCH",
    { isAvailable: true }
  );

  assert.equal(response.status, 400);
});

test("delivery status rejects unsupported transitions", async () => {
  const response = await request(
    "/api/riders/deliveries/12/status",
    "PATCH",
    { status: "CANCELLED" }
  );

  assert.equal(response.status, 400);
});

test("order event handlers reject invalid identifiers before database access", async () => {
  await assert.rejects(
    createDeliveryFromOrder(null),
    /invalid ID or delivery address/i
  );
  await assert.rejects(
    cancelDelivery(0),
    /invalid order ID/i
  );
});
