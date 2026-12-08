export async function api(path, { method = "GET", body } = {}) {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== "login")
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  if (!response.ok) throw Object.assign(new Error(data.error || "Something went wrong."), { fields: data.fields, status: response.status });
  return data;
}

/** A message to show on the next page, e.g. after saving. */
export function flash(message, type = "success") {
  window.sessionStorage.setItem("flash", JSON.stringify({ message, type }));
}
