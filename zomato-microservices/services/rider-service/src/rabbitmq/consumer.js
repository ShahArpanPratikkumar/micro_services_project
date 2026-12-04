const {
  cancelDelivery,
  createDeliveryFromOrder
} = require("../services/deliveryService");
const { getChannel, QUEUE } = require("./connection");

const startConsumer = async () => {
  const channel = getChannel();

  if (!channel) {
    throw new Error("RabbitMQ channel is not ready");
  }

  await channel.prefetch(1);
  await channel.consume(QUEUE, async (message) => {
    if (!message) {
      return;
    }

    let event;

    try {
      event = JSON.parse(message.content.toString());
    } catch (error) {
      console.error(
        "Discarding malformed order event:",
        error.message
      );
      channel.nack(message, false, false);
      return;
    }

    if (!event || typeof event !== "object" || Array.isArray(event)) {
      console.error("Discarding invalid order event");
      channel.nack(message, false, false);
      return;
    }

    const knownEvent =
      event.type === "order.created" ||
      event.type === "order.cancelled";

    if (!knownEvent) {
      channel.ack(message);
      return;
    }

    if (
      !Number.isSafeInteger(event.orderId) ||
      event.orderId <= 0 ||
      (
        event.type === "order.created" &&
        (
          typeof event.deliveryAddress !== "string" ||
          !event.deliveryAddress.trim()
        )
      )
    ) {
      console.error("Discarding order event with invalid fields");
      channel.nack(message, false, false);
      return;
    }

    try {
      if (event.type === "order.created") {
        await createDeliveryFromOrder(event);
      } else if (event.type === "order.cancelled") {
        await cancelDelivery(event.orderId);
      }

      channel.ack(message);
    } catch (error) {
      console.error(
        `Failed to process ${event.type || "unknown"} event:`,
        error.message
      );
      channel.nack(message, false, true);
    }
  });

  console.log("Rider Service listening for order events");
};

module.exports = startConsumer;
