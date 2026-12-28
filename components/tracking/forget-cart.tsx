"use client";

import { useEffect } from "react";
import { endPaying } from "@/lib/cart";

export function ForgetCart({ page, paid }: { page: string; paid: boolean }) {
  useEffect(() => endPaying(page, paid), [page, paid]);
  return null;
}
