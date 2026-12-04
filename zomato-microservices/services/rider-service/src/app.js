const cors = require("cors");
const express = require("express");
const riderRoutes = require("./routes/riderRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({
    service: "rider-service",
    status: "OK"
  });
});

app.use("/api/riders", riderRoutes);

module.exports = app;
