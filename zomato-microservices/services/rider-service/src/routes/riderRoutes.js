const express = require("express");
const {
  changeDeliveryStatus,
  createRider,
  getDeliveryByOrderId,
  getDeliveries,
  getRiderById,
  getRiders,
  updateAvailability
} = require("../controllers/riderController");

const router = express.Router();

router.post("/", createRider);
router.get("/", getRiders);
router.get("/deliveries", getDeliveries);
router.get("/deliveries/:orderId", getDeliveryByOrderId);
router.patch(
  "/deliveries/:orderId/status",
  changeDeliveryStatus
);
router.patch("/:id/availability", updateAvailability);
router.get("/:id", getRiderById);

module.exports = router;
