import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { Customer } from "@/lib/models/Customer";
import { getAdminFromRequest } from "@/lib/auth";

function normalizeDigits(phone: string): string {
  const digits = String(phone || "").replace(/[^0-9]/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function normalizeTier(raw: string): "High-Value" | "Mid-Level" | "Budget" {
  const val = String(raw || "").trim().toLowerCase();
  if (val.includes("high") || val.includes("vip") || val.includes("luxury")) return "High-Value";
  if (val.includes("budget") || val.includes("low")) return "Budget";
  return "Mid-Level";
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const body = await req.json();
    const rows = body?.customers;

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "No customer rows provided for import." },
        { status: 400 }
      );
    }

    // Fetch existing phones to avoid duplicates
    const existing = await Customer.find({}, { phone: 1 }).lean();
    const existingPhoneSet = new Set<string>(
      existing.map((c: any) => normalizeDigits(c.phone)).filter(Boolean)
    );

    const toInsert: any[] = [];
    let skippedDuplicates = 0;
    let invalidRows = 0;

    for (const row of rows) {
      const name = String(row.name || "").trim();
      const phone = String(row.phone || "").trim();
      const normPhone = normalizeDigits(phone);

      if (!name || !normPhone || normPhone.length < 10) {
        invalidRows++;
        continue;
      }

      if (existingPhoneSet.has(normPhone)) {
        skippedDuplicates++;
        continue;
      }

      existingPhoneSet.add(normPhone);

      const whatsapp = String(row.whatsappNumber || row.whatsapp || phone).trim();
      const email = String(row.email || "").trim().toLowerCase();
      const professions = Array.isArray(row.professions)
        ? row.professions.map((p: any) => String(p).trim()).filter(Boolean)
        : String(row.professions || "")
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean);

      const city = String(row.city || "").trim();
      const state = String(row.state || "").trim();
      const address = String(row.address || "").trim();

      const locations =
        address || city || state
          ? [
              {
                label: "Home",
                address,
                city: city || "Rewa",
                state: state || "Madhya Pradesh",
                mapUrl: "",
                isPrimary: true,
              },
            ]
          : [];

      toInsert.push({
        name,
        phone,
        whatsappNumber: whatsapp || phone,
        email,
        professions,
        locations,
        customerTier: normalizeTier(row.customerTier || row.tier || ""),
        notes: String(row.notes || "").trim(),
        tags: [],
        children: [],
        maritalStatus: "Married",
        totalBookingsCount: 0,
        totalSpent: 0,
      });
    }

    if (toInsert.length > 0) {
      await Customer.insertMany(toInsert);
    }

    return NextResponse.json({
      success: true,
      importedCount: toInsert.length,
      skippedDuplicates,
      invalidRows,
      message: `Imported ${toInsert.length} customer(s)${
        skippedDuplicates > 0 ? `, ${skippedDuplicates} duplicate(s) skipped` : ""
      }${invalidRows > 0 ? `, ${invalidRows} invalid row(s) skipped (missing Name or valid Phone)` : ""}.`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || "Failed to import customers." },
      { status: 500 }
    );
  }
}
