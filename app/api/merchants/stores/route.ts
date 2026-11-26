import { NextResponse } from "next/server";
import { pool, ensureDB } from "@/lib/db";
import { handleError, requireUser } from "@/lib/auth";

// قائمة المحلات المعتمدة — يختار منها العميل المحل اللي يرسل له طلبه الخاص
export async function GET() {
  try {
    await ensureDB();
    await requireUser();
    const [rows] = await pool.query(
      "SELECT user_id AS id, store_name, city, logo_url FROM merchants WHERE status = 'approved' ORDER BY store_name"
    );
    return NextResponse.json(rows);
  } catch (error) {
    return handleError(error);
  }
}
