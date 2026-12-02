import { NextRequest, NextResponse } from "next/server";
import { registerUser, setSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { email?: unknown; name?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректное тело запроса" }, { status: 400 });
  }

  const { email, name, password } = body;
  if (typeof email !== "string" || typeof name !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "Заполни все поля" }, { status: 400 });
  }

  let result: Awaited<ReturnType<typeof registerUser>>;
  try {
    result = await registerUser({ email, name, password });
  } catch (e: unknown) {
    // Чаще всего — не подключена база (DATABASE_URL) на хостинге
    console.error("auth error:", e);
    const msg = e instanceof Error && /DATABASE_URL/.test(e.message)
      ? "Вход временно недоступен: база данных не подключена"
      : "Сервер не смог обработать запрос, попробуйте позже";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  setSessionCookie(result.user.id);
  return NextResponse.json({ user: result.user });
}
