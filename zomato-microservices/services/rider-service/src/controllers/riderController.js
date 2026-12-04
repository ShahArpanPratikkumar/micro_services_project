const { pool } = require("../config/db");
const {
  setRiderAvailability,
  updateDeliveryStatus
} = require("../services/deliveryService");

const parsePositiveInteger = (value) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0
    ? parsed
    : null;
};

const createRider = async (req, res) => {
  const { name, email, phone, vehicleType } = req.body || {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof phone !== "string" ||
    !phone.trim() ||
    typeof vehicleType !== "string" ||
    !vehicleType.trim()
  ) {
    return res.status(400).json({
      message: "name, email, phone and vehicleType are required"
    });
  }

  try {
    const result = await pool.query(
      `
        INSERT INTO riders (name, email, phone, vehicle_type)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `,
      [
        name.trim(),
        email.trim().toLowerCase(),
        phone.trim(),
        vehicleType.trim()
      ]
    );

    return res.status(201).json({
      message: "Rider created",
      rider: result.rows[0]
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "A rider with this email already exists"
      });
    }

    console.error("Failed to create rider:", error.message);
    return res.status(500).json({ message: "Server error" });
  }
};

const getRiders = async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT *
        FROM riders
        ORDER BY created_at DESC, id DESC
      `
    );

    return res.json({ riders: result.rows });
  } catch (error) {
    console.error("Failed to retrieve riders:", error.message);
    return res.status(500).json({ message: "Server error" });
  }
};

const getRiderById = async (req, res) => {
  const riderId = parsePositiveInteger(req.params.id);

  if (!riderId) {
    return res.status(400).json({ message: "Invalid rider ID" });
  }

  try {
    const result = await pool.query(
      "SELECT * FROM riders WHERE id = $1",
      [riderId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Rider not found" });
    }

    return res.json({ rider: result.rows[0] });
  } catch (error) {
    console.error("Failed to retrieve rider:", error.message);
    return res.status(500).json({ message: "Server error" });
  }
};

const updateAvailability = async (req, res) => {
  const riderId = parsePositiveInteger(req.params.id);
  const { isAvailable } = req.body || {};

  if (!riderId) {
    return res.status(400).json({ message: "Invalid rider ID" });
  }

  if (typeof isAvailable !== "boolean") {
    return res.status(400).json({
      message: "isAvailable must be a boolean"
    });
  }

  try {
    const result = await setRiderAvailability(
      riderId,
      isAvailable
    );

    if (!result.rider) {
      return res.status(404).json({ message: "Rider not found" });
    }

    if (result.conflict) {
      return res.status(409).json({
        message: "Rider has an active delivery"
      });
    }

    return res.json({
      message: "Rider availability updated",
      rider: result.rider
    });
  } catch (error) {
    console.error(
      "Failed to update rider availability:",
      error.message
    );
    return res.status(500).json({ message: "Server error" });
  }
};

const getDeliveries = async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          deliveries.*,
          riders.name AS rider_name,
          riders.phone AS rider_phone
        FROM deliveries
        LEFT JOIN riders ON riders.id = deliveries.rider_id
        ORDER BY deliveries.created_at DESC, deliveries.order_id DESC
      `
    );

    return res.json({ deliveries: result.rows });
  } catch (error) {
    console.error("Failed to retrieve deliveries:", error.message);
    return res.status(500).json({ message: "Server error" });
  }
};

const getDeliveryByOrderId = async (req, res) => {
  const orderId = parsePositiveInteger(req.params.orderId);

  if (!orderId) {
    return res.status(400).json({ message: "Invalid order ID" });
  }

  try {
    const result = await pool.query(
      `
        SELECT
          deliveries.*,
          riders.name AS rider_name,
          riders.phone AS rider_phone
        FROM deliveries
        LEFT JOIN riders ON riders.id = deliveries.rider_id
        WHERE deliveries.order_id = $1
      `,
      [orderId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Delivery not found" });
    }

    return res.json({ delivery: result.rows[0] });
  } catch (error) {
    console.error("Failed to retrieve delivery:", error.message);
    return res.status(500).json({ message: "Server error" });
  }
};

const changeDeliveryStatus = async (req, res) => {
  const orderId = parsePositiveInteger(req.params.orderId);
  const { status } = req.body || {};

  if (!orderId) {
    return res.status(400).json({ message: "Invalid order ID" });
  }

  if (!["OUT_FOR_DELIVERY", "DELIVERED"].includes(status)) {
    return res.status(400).json({
      message: "status must be OUT_FOR_DELIVERY or DELIVERED"
    });
  }

  try {
    const result = await updateDeliveryStatus(orderId, status);

    if (!result.delivery) {
      return res.status(404).json({ message: "Delivery not found" });
    }

    if (result.conflict) {
      return res.status(409).json({
        message: `Delivery cannot be changed from ${result.delivery.status} to ${status}`
      });
    }

    return res.json({
      message: "Delivery status updated",
      delivery: result.delivery
    });
  } catch (error) {
    console.error("Failed to update delivery:", error.message);
    return res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  changeDeliveryStatus,
  createRider,
  getDeliveryByOrderId,
  getDeliveries,
  getRiderById,
  getRiders,
  updateAvailability
};
