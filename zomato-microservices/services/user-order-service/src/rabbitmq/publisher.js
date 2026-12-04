const {
  getChannel,
  QUEUE,
  RIDER_QUEUE
} = require("./connection");

const publishOrderEvent = (event) => {
  const channel = getChannel();

  if (!channel) {
    throw new Error(
      "RabbitMQ channel is not ready"
    );
  }

  const message = Buffer.from(
    JSON.stringify(event)
  );

  const options = {
    persistent: true
  };

  channel.sendToQueue(
    QUEUE,
    message,
    options
  );

  channel.sendToQueue(
    RIDER_QUEUE,
    message,
    options
  );

  console.log(
    "RabbitMQ event published:",
    event.type
  );
};

module.exports =
  publishOrderEvent;