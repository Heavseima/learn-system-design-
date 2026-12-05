import type { ComponentType } from "react";
import type { LabId } from "@/content/types";
import Availability from "./availability";
import Cache from "./cache";
import Capacity from "./capacity";
import ConsistentHashing from "./consistent-hashing";
import LlmCost from "./llm-cost";
import LoadBalancer from "./load-balancer";
import Queue from "./queue";
import Quorum from "./quorum";
import RateLimiter from "./rate-limiter";
import TailLatency from "./tail-latency";

/** Lab id to its client component. Each lab lives in src/labs/<id>/index.tsx. */
export const labComponents: Record<LabId, ComponentType> = {
  capacity: Capacity,
  "load-balancer": LoadBalancer,
  "consistent-hashing": ConsistentHashing,
  cache: Cache,
  "rate-limiter": RateLimiter,
  quorum: Quorum,
  queue: Queue,
  "tail-latency": TailLatency,
  availability: Availability,
  "llm-cost": LlmCost,
};
