import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const accessToken = authorization.replace("Bearer ", "");

    const supabaseAuth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(accessToken);

    if (userError || !user) {
      return NextResponse.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const supabaseAdmin = createAdminClient();

    const { data: employee, error: employeeLookupError } =
      await supabaseAdmin
        .from("employees")
        .select("id, auth_user_id")
        .eq("auth_user_id", user.id)
        .single();

    if (employeeLookupError || !employee) {
      return NextResponse.json(
        {
          error:
            "No WorkRadar employee record is linked to this account.",
        },
        { status: 404 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from("employees")
      .update({
        account_setup_complete: true,
        status: "Active",
      })
      .eq("id", employee.id);

    if (updateError) {
      return NextResponse.json(
        {
          error:
            "Could not mark the WorkRadar account as active: " +
            updateError.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Account setup completed.",
    });
  } catch (error) {
    console.error("Complete account setup error:", error);

    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 }
    );
  }
}
