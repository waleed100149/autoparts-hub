import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { HttpError, handleError, requireAdmin, requireUser, type SessionUser } from "@/lib/auth";
import { parseId, parseSupportBody } from "@/lib/validate";

type Ctx = { params: Promise<{ id: string }> };
const STATUSES = ["open", "answered", "closed"];

/** التذكرة لصاحبها أو للإدارة فقط — غيرهم يشوف "غير موجودة" */
async function loadTicket(id: number, user: SessionUser) {
  const [rows]: any = await pool.query(
    `SELECT t.*, m.store_name FROM support_tickets t LEFT JOIN merchants m ON m.user_id = t.user_id WHERE t.id = ?`,
    [id]
  );
  const ticket = rows[0];
  if (!ticket || (user.role !== "admin" && ticket.user_id !== user.id)) throw new HttpError(404, "التذكرة غير موجودة");
  return ticket;
}

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const user = await requireUser();
    const ticket = await loadTicket(parseId((await params).id, "رقم التذكرة"), user);
    const [messages]: any = await pool.query(
      "SELECT id, sender, sender_name, body, created_at FROM support_messages WHERE ticket_id = ? ORDER BY id",
      [ticket.id]
    );
    return NextResponse.json({ ticket, messages });
  } catch (error) {
    return handleError(error);
  }
}

// رد على التذكرة: رد الإدارة يخليها "تم الرد"، ورد صاحبها يرجعها "مفتوحة"
export async function POST(req: Request, { params }: Ctx) {
  const conn = await pool.getConnection();
  try {
    const user = await requireUser();
    const ticket = await loadTicket(parseId((await params).id, "رقم التذكرة"), user);
    const body = parseSupportBody((await req.json())?.message);
    const isAdmin = user.role === "admin";

    await conn.beginTransaction();
    await conn.execute("INSERT INTO support_messages (ticket_id, sender, sender_name, body) VALUES (?, ?, ?, ?)", [
      ticket.id,
      isAdmin ? "admin" : "user",
      isAdmin ? "الدعم الفني" : user.name,
      body,
    ]);
    await conn.execute("UPDATE support_tickets SET status = ? WHERE id = ?", [isAdmin ? "answered" : "open", ticket.id]);
    await conn.commit();

    return NextResponse.json({ message: "تم إرسال الرد" }, { status: 201 });
  } catch (error) {
    await conn.rollback().catch(() => {});
    return handleError(error);
  } finally {
    conn.release();
  }
}

// الإدارة: إغلاق التذكرة أو إعادة فتحها
export async function PUT(req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = parseId((await params).id, "رقم التذكرة");
    const status = String((await req.json())?.status ?? "");
    if (!STATUSES.includes(status)) throw new HttpError(400, "حالة التذكرة غير صالحة");
    const [result]: any = await pool.execute("UPDATE support_tickets SET status = ? WHERE id = ?", [status, id]);
    if (result.affectedRows === 0) throw new HttpError(404, "التذكرة غير موجودة");
    return NextResponse.json({ message: "تم تحديث حالة التذكرة" });
  } catch (error) {
    return handleError(error);
  }
}
