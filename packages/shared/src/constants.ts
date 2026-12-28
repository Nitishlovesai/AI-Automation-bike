import { Constants } from "./db.types.js";

// Use the generated enum lists so validation follows the deployed schema.
export const ENUMS = Constants.public.Enums;
export const FLOWS = [
  "bike",
  "ride",
  "service",
  "status",
  "parts",
  "finance",
  "exchange",
] as const;
