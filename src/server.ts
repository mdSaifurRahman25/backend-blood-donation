import express from "express";
import type { Request, Response } from "express";
import cors from "cors";
import { env } from "./config/env.js";

const app = express();

app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);
app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    ok: true,
    message: "Backend is running",
    environment: env.nodeEnv,
  });
});

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({ ok: true, message: "Server is working..." });
});

app.listen(env.port, () => {
  console.log(`Server running on http://localhost:${env.port}`);
});
