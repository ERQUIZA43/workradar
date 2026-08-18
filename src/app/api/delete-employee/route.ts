import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase-admin";

function roleRank(role: string | null | undefined) {
  if (role === "Admin") return 4;
  if (role === "Manager") return 3;
  if (role === "Accountant") return 2;
  return 1;
}

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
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

    const body = await request.json();
    const employeeId = body?.employeeId;

    if (!employeeId) {
      return NextResponse.json(
        { error: "Employee ID is required." },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();

    const { data: actor, error: actorError } = await supabaseAdmin
      .from("employees")
      .select("id, role, app_role, status, auth_user_id")
      .eq("auth_user_id", user.id)
      .single();

    if (actorError || !actor || actor.status !== "Active") {
      return NextResponse.json(
        { error: "Your WorkRadar employee account is not active." },
        { status: 403 }
      );
    }

    if (!["Admin", "Manager", "Accountant"].includes(actor.role)) {
      return NextResponse.json(
        { error: "You do not have permission to delete employees." },
        { status: 403 }
      );
    }

    const { data: target, error: targetError } = await supabaseAdmin
      .from("employees")
      .select("id, name, role, app_role, auth_user_id")
      .eq("id", employeeId)
      .single();

    if (targetError || !target) {
      return NextResponse.json(
        { error: "Employee not found." },
        { status: 404 }
      );
    }

    if (target.id === actor.id || target.auth_user_id === user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account." },
        { status: 403 }
      );
    }

    const actorRank = roleRank(actor.role || actor.app_role);
    const targetRank = roleRank(target.role || target.app_role);

    if (actorRank <= targetRank) {
      return NextResponse.json(
        {
          error:
            "You can only delete employees below your role level.",
        },
        { status: 403 }
      );
    }

    if (target.auth_user_id) {
      const { error: authDeleteError } =
        await supabaseAdmin.auth.admin.deleteUser(target.auth_user_id);

      if (authDeleteError) {
        return NextResponse.json(
          {
            error:
              "Could not remove the employee's WorkRadar login: " +
              authDeleteError.message,
          },
          { status: 500 }
        );
      }
    }

    const { error: employeeDeleteError } = await supabaseAdmin
      .from("employees")
      .delete()
      .eq("id", target.id);

    if (employeeDeleteError) {
      return NextResponse.json(
        {
          error:
            "The login was removed, but the employee record could not be deleted: " +
            employeeDeleteError.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `${target.name} was deleted.`,
    });
  } catch (error) {
    console.error("Delete employee error:", error);

    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 }
    );
  }
}
