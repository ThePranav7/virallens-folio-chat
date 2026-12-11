import type { NextApiRequest, NextApiResponse } from "next";
import app from "@/server/app";

export const config = { api: { bodyParser: false } };

export default function handler(request: NextApiRequest, response: NextApiResponse): void {
  app(request as never, response as never);
}
