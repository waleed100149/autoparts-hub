import { NextResponse } from "next/server";
import type { PoolConnection } from "mysql2/promise";
import { ensureDB, pool } from "@/lib/db";
import { HttpError, getSessionUser, handleError, requireUser } from "@/lib/auth";
import { parseSupportTicket } from "@/lib/validate";

const TICKET_FIELDS = `t.id, t.user_id, t.requester_role, t.name, t.email, t.phone, t.category, t.subject, t.status,
  t.created_at, t.updated_at, m.store_name,
  (SELECT COUNT(*) FROM support_messages sm WHERE sm.ticket_id = t.id) AS messages_count`;

// الإدارة تشوف كل التذاكر، والعميل والتاجر يشوفون تذاكرهم فقط
export async function GET() {
  try {
    const user = await requireUser();
    const [rows]: any =
      user.role === "admin"
        ? await pool.query(
            `SELECT ${TICKET_FIELDS} FROM support_tickets t LEFT JOIN merchants m ON m.user_id = t.user_id
             ORDER BY FIELD(t.status, 'open', 'answered', 'closed'), t.updated_at DESC`
          )
        : await pool.query(
            `SELECT ${TICKET_FIELDS} FROM support_tickets t LEFT JOIN merchants m ON m.user_id = t.user_id
             WHERE t.user_id = ? ORDER BY t.updated_at DESC`,
            [user.id]
          );
    return NextResponse.json(rows.map((r: any) => ({ ...r, messages_count: Number(r.messages_count) })));
  } catch (error) {
    return handleError(error);
  }
}

// فتح تذكرة جديدة — متاح للزوار والعملاء والتجار (حتى التاجر غير المعتمد)
export async function POST(req: Request) {
  let conn: PoolConnection | null = null;
  try {
    await ensureDB();
    const body = await req.json();
    // حقل مخفي في النموذج — البوتات تعبّيه والإنسان ما يشوفه
    if (body?.website) throw new HttpError(400, "تعذر إرسال الطلب");

    const user = await getSessionUser();
    if (user?.role === "admin") throw new HttpError(403, "حساب الإدارة يرد على التذاكر ولا يفتحها");

    const data = parseSupportTicket(body, !user);
    const requester = user
      ? { user_id: user.id, role: user.role, name: user.name, email: user.email, phone: null as string | null }
      : { user_id: null, role: "guest", name: data.name!, email: data.email!, phone: data.phone ?? null };

    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [result]: any = await conn.execute(
      `INSERT INTO support_tickets (user_id, requester_role, name, email, phone, category, subject, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open')`,
      [requester.user_id, requester.role, requester.name, requester.email, requester.phone, data.category, data.subject]
    );
    const ticketId = result.insertId;
    await conn.execute("INSERT INTO support_messages (ticket_id, sender, sender_name, body) VALUES (?, 'user', ?, ?)", [
      ticketId,
      requester.name,
      data.message,
    ]);
    await conn.commit();

    return NextResponse.json({ message: "تم إرسال طلب الدعم بنجاح", ticketId }, { status: 201 });
  } catch (error) {
    await conn?.rollback().catch(() => {});
    return handleError(error);
  } finally {
    conn?.release();
  }
}
