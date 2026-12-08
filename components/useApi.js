"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

const inflight = new Map(); // avoids a double request (and double access-log entry) in development
function get(path) {
  if (!inflight.has(path)) inflight.set(path, api(path).finally(() => inflight.delete(path)));
  return inflight.get(path);
}

/** Loads GET /api/<path>; pass null to wait. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: "" });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let current = true;
    get(path)
      .then((data) => current && setState({ data, error: "" }))
      .catch((e) => current && setState({ data: null, error: e.message }));
    return () => { current = false; };
  }, [path, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}

/** The page's ?query=values, null until the page is in the browser. */
export function useQueryString() {
  const [values, setValues] = useState(null);
  useEffect(() => setValues(Object.fromEntries(new URLSearchParams(window.location.search))), []);
  return values;
}
