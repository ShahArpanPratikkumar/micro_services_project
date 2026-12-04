# Zomato Microservices

## Rider service

`services/rider-service` manages rider profiles and delivery assignments. It
uses PostgreSQL and consumes order events from its own durable RabbitMQ queue,
so restaurant and rider consumers each receive a copy of every order event.

1. Copy `services/rider-service/.env.example` to `.env` and set the PostgreSQL
   credentials and `RABBITMQ_URL`.
2. Create the configured PostgreSQL database and make sure PostgreSQL and
   RabbitMQ are running.
3. From `services/rider-service`, run `npm install`, then `npm start`.
   Run `npm test` there for the rider API validation tests.
4. The API gateway forwards `/api/riders` to `http://localhost:5003` by
   default. Set `RIDER_SERVICE_URL` in the gateway environment to override it.

The rider service creates its `riders` and `deliveries` tables on startup.
Register a rider with `POST /api/riders` using `name`, `email`, `phone`, and
`vehicleType`; use `PATCH /api/riders/:id/availability` with an `isAvailable`
boolean to make a rider available for assignment. New `order.created` events
create pending deliveries and assign an available rider when possible.
Deliveries can be listed at `GET /api/riders/deliveries`; update a delivery
through `PATCH /api/riders/deliveries/:orderId/status` with `OUT_FOR_DELIVERY`
or `DELIVERED`. Cancelling an order releases its assigned rider.
