const { pool } = require("../config/db");

const withTransaction = async (work) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Failed to roll back delivery transaction:",
        rollbackError.message
      );
    }

    throw error;
  } finally {
    client.release();
  }
};

const assignDelivery = async (orderId) =>
  withTransaction(async (client) => {
    const deliveryResult = await client.query(
      `
        SELECT *
        FROM deliveries
        WHERE order_id = $1
        FOR UPDATE
      `,
      [orderId]
    );
    const delivery = deliveryResult.rows[0];

    if (!delivery || delivery.status !== "PENDING") {
      return delivery || null;
    }

    const riderResult = await client.query(
      `
        SELECT id
        FROM riders
        WHERE is_available = TRUE
        ORDER BY created_at ASC, id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `
    );
    const rider = riderResult.rows[0];

    if (!rider) {
      return delivery;
    }

    await client.query(
      `
        UPDATE riders
        SET is_available = FALSE,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `,
      [rider.id]
    );

    const result = await client.query(
      `
        UPDATE deliveries
        SET rider_id = $2,
            status = 'ASSIGNED',
            updated_at = CURRENT_TIMESTAMP
        WHERE order_id = $1
        RETURNING *
      `,
      [orderId, rider.id]
    );

    return result.rows[0];
  });

const assignPendingDeliveries = async () => {
  const result = await pool.query(
    `
      SELECT order_id
      FROM deliveries
      WHERE status = 'PENDING'
      ORDER BY created_at ASC, order_id ASC
    `
  );

  for (const delivery of result.rows) {
    await assignDelivery(delivery.order_id);
  }
};

const createDeliveryFromOrder = async (event) => {
  if (
    !event ||
    !Number.isSafeInteger(event.orderId) ||
    event.orderId <= 0 ||
    typeof event.deliveryAddress !== "string" ||
    !event.deliveryAddress.trim()
  ) {
    throw new Error("Order event has an invalid ID or delivery address");
  }

  const result = await pool.query(
    `
      INSERT INTO deliveries (order_id, delivery_address)
      VALUES ($1, $2)
      ON CONFLICT (order_id) DO NOTHING
      RETURNING *
    `,
    [event.orderId, event.deliveryAddress.trim()]
  );

  if (result.rows.length === 0) {
    const existing = await pool.query(
      "SELECT * FROM deliveries WHERE order_id = $1",
      [event.orderId]
    );

    if (existing.rows.length === 0) {
      throw new Error(
        `Delivery for order ${event.orderId} could not be retrieved`
      );
    }
  }

  return assignDelivery(event.orderId);
};

const cancelDelivery = async (orderId) => {
  if (!Number.isSafeInteger(orderId) || orderId <= 0) {
    throw new Error("Order event has an invalid order ID");
  }

  const delivery = await withTransaction(async (client) => {
    const result = await client.query(
      `
        SELECT *
        FROM deliveries
        WHERE order_id = $1
        FOR UPDATE
      `,
      [orderId]
    );
    const current = result.rows[0];

    if (!current || current.status === "CANCELLED") {
      return current || null;
    }

    if (current.status === "DELIVERED") {
      console.warn(
        `Ignoring cancellation for delivered order ${orderId}`
      );
      return current;
    }

    if (current.rider_id !== null) {
      await client.query(
        `
          UPDATE riders
          SET is_available = TRUE,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `,
        [current.rider_id]
      );
    }

    const updated = await client.query(
      `
        UPDATE deliveries
        SET status = 'CANCELLED',
            updated_at = CURRENT_TIMESTAMP
        WHERE order_id = $1
        RETURNING *
      `,
      [orderId]
    );

    return updated.rows[0];
  });

  await assignPendingDeliveries();
  return delivery;
};

const setRiderAvailability = async (riderId, isAvailable) => {
  const result = await withTransaction(async (client) => {
    const riderResult = await client.query(
      "SELECT * FROM riders WHERE id = $1 FOR UPDATE",
      [riderId]
    );
    const rider = riderResult.rows[0];

    if (!rider) {
      return { rider: null, conflict: false };
    }

    if (isAvailable) {
      const activeDelivery = await client.query(
        `
          SELECT order_id
          FROM deliveries
          WHERE rider_id = $1
            AND status IN ('ASSIGNED', 'OUT_FOR_DELIVERY')
          LIMIT 1
        `,
        [riderId]
      );

      if (activeDelivery.rows.length > 0) {
        return { rider, conflict: true };
      }
    }

    const updated = await client.query(
      `
        UPDATE riders
        SET is_available = $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING *
      `,
      [riderId, isAvailable]
    );

    return { rider: updated.rows[0], conflict: false };
  });

  if (result.rider && isAvailable && !result.conflict) {
    await assignPendingDeliveries();
  }

  return result;
};

const updateDeliveryStatus = async (orderId, nextStatus) => {
  const result = await withTransaction(async (client) => {
    const deliveryResult = await client.query(
      `
        SELECT *
        FROM deliveries
        WHERE order_id = $1
        FOR UPDATE
      `,
      [orderId]
    );
    const delivery = deliveryResult.rows[0];

    if (!delivery) {
      return { delivery: null, conflict: false };
    }

    const validNextStatus = {
      ASSIGNED: "OUT_FOR_DELIVERY",
      OUT_FOR_DELIVERY: "DELIVERED"
    };

    if (validNextStatus[delivery.status] !== nextStatus) {
      return { delivery, conflict: true };
    }

    const updated = await client.query(
      `
        UPDATE deliveries
        SET status = $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE order_id = $1
        RETURNING *
      `,
      [orderId, nextStatus]
    );

    if (nextStatus === "DELIVERED") {
      await client.query(
        `
          UPDATE riders
          SET is_available = TRUE,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `,
        [delivery.rider_id]
      );
    }

    return { delivery: updated.rows[0], conflict: false };
  });

  if (result.delivery && nextStatus === "DELIVERED" && !result.conflict) {
    await assignPendingDeliveries();
  }

  return result;
};

module.exports = {
  assignPendingDeliveries,
  cancelDelivery,
  createDeliveryFromOrder,
  setRiderAvailability,
  updateDeliveryStatus
};
