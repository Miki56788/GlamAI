import { NextRequest, NextResponse } from "next/server";
import { authenticate, setSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректное тело запроса" }, { status: 400 });
  }

  const { email, password } = body;
  if (typeof email !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "Введи email и пароль" }, { status: 400 });
  }

  let user: Awaited<ReturnType<typeof authenticate>>;
  try {
    user = await authenticate(email, password);
  } catch (e: unknown) {
    console.error("auth error:", e);
    const msg = e instanceof Error && /DATABASE_URL/.test(e.message)
      ? "Вход временно недоступен: база данных не подключена"
      : "Сервер не смог обработать запрос, попробуйте позже";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
  if (!user) {
    return NextResponse.json({ error: "Неверный email или пароль" }, { status: 401 });
  }

  setSessionCookie(user.id);
  return NextResponse.json({ user });
}
