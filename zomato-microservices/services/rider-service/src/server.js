require("dotenv").config();

const app = require("./app");
const { connectDB, pool } = require("./config/db");
const {
  closeRabbitMQ,
  connectRabbitMQ
} = require("./rabbitmq/connection");
const startConsumer = require("./rabbitmq/consumer");

const PORT = Number(process.env.PORT || 5003);

const startServer = async () => {
  await connectDB();
  await connectRabbitMQ();
  await startConsumer();

  const server = app.listen(PORT, () => {
    console.log(`Rider Service running on port ${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      try {
        await closeRabbitMQ();
        await pool.end();
        process.exit(0);
      } catch (error) {
        console.error("Failed to shut down Rider Service:", error);
        process.exit(1);
      }
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  return server;
};

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Failed to start Rider Service:", error.message);
    process.exit(1);
  });
}

module.exports = { startServer };
