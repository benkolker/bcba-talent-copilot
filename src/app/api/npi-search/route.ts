import { NextRequest, NextResponse } from "next/server";
import { listCandidates } from "@/lib/db";
import type { NpiPractitioner } from "@/lib/types";

interface NppesAddress {
  address_purpose?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  telephone_number?: string;
}

interface NppesTaxonomy {
  code?: string;
  desc?: string;
  primary?: boolean;
  license?: string;
  state?: string;
}

interface NppesResult {
  number?: string | number;
  basic?: {
    first_name?: string;
    last_name?: string;
    credential?: string;
  };
  addresses?: NppesAddress[];
  taxonomies?: NppesTaxonomy[];
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const state = (searchParams.get("state") || "RI").toUpperCase();
  const city = (searchParams.get("city") || "").trim();
  const zip = (searchParams.get("zip") || "").trim();
  const limit = Math.min(40, Math.max(5, Number(searchParams.get("limit") || 20)));

  const params = new URLSearchParams({
    version: "2.1",
    enumeration_type: "NPI-1",
    taxonomy_description: "Behavior Analyst",
    state: state === "MA" ? "MA" : "RI",
    limit: String(limit),
  });
  if (city) params.set("city", city);
  if (zip) params.set("postal_code", zip);

  const apiUrl = `https://npiregistry.cms.hhs.gov/api/?${params.toString()}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(apiUrl, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json(
        { error: `CMS NPPES API returned HTTP ${res.status}`, practitioners: [], queryUrl: apiUrl },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { result_count?: number; results?: NppesResult[] };
    const existingNpis = new Set(
      listCandidates()
        .map((c) => c.npi)
        .filter((n): n is string => Boolean(n))
    );

    const practitioners: NpiPractitioner[] = (data.results || []).map((item) => {
      const npi = String(item.number || "");
      const basic = item.basic || {};
      const practiceAddr =
        item.addresses?.find((a) => a.address_purpose === "LOCATION") ||
        item.addresses?.[0] ||
        {};
      const primaryTax =
        item.taxonomies?.find((t) => t.primary) || item.taxonomies?.[0] || {};

      return {
        npi,
        firstName: titleCase(basic.first_name || "Unknown"),
        lastName: titleCase(basic.last_name || "Practitioner"),
        credentials: (basic.credential || "BCBA").replace(/\.$/, ""),
        city: titleCase(practiceAddr.city || ""),
        state: (practiceAddr.state || state).toUpperCase(),
        zip: (practiceAddr.postal_code || "").slice(0, 5),
        phone: practiceAddr.telephone_number || "Not listed",
        licenseNumber: primaryTax.license
          ? `${primaryTax.state || state}-${primaryTax.license}`
          : "Pending verification",
        taxonomy: primaryTax.code
          ? `${primaryTax.code} - ${primaryTax.desc || "Behavior Analyst"}`
          : "103K00000X - Behavior Analyst",
        alreadyImported: existingNpis.has(npi),
      };
    });

    return NextResponse.json({
      count: data.result_count ?? practitioners.length,
      practitioners,
      source: "CMS NPPES v2.1 Live API",
      queryUrl: apiUrl,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `Unable to reach CMS NPPES API: ${error.message}`
            : "Unable to reach CMS NPPES API",
        practitioners: [],
        queryUrl: apiUrl,
      },
      { status: 502 }
    );
  }
}

function titleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
