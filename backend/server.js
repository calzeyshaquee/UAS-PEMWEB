const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/transactions", (req, res) => {
  const dummy = [
    {
      id: 1,
      from: "0x1111111111111111111111111111111111111111",
      amountEth: "0.02",
      timestamp: Math.floor(Date.now() / 1000),
      note: "dummy",
    },
    {
      id: 2,
      from: "0x2222222222222222222222222222222222222222",
      amountEth: "0.05",
      timestamp: Math.floor(Date.now() / 1000) - 3600,
      note: "dummy",
    },
  ];

  res.json(dummy);
});

app.listen(5000, () => {
  console.log("Backend running on http://localhost:5000");
});
