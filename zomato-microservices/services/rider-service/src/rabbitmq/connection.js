const amqp = require("amqplib");

let connection;
let channel;

const QUEUE = "rider_order_events";

const connectRabbitMQ = async () => {
  if (!process.env.RABBITMQ_URL) {
    throw new Error("RABBITMQ_URL is not configured");
  }

  connection = await amqp.connect(process.env.RABBITMQ_URL);
  channel = await connection.createChannel();

  await channel.assertQueue(QUEUE, {
    durable: true
  });

  console.log("Rider Service connected to RabbitMQ");
};

const getChannel = () => channel;

const closeRabbitMQ = async () => {
  if (channel) {
    await channel.close();
    channel = null;
  }

  if (connection) {
    await connection.close();
    connection = null;
  }
};

module.exports = {
  closeRabbitMQ,
  connectRabbitMQ,
  getChannel,
  QUEUE
};
