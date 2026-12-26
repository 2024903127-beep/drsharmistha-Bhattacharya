import { ImageResponse } from "next/og";
import { categories } from "@/lib/content";
import { OgBrandCrest } from "@/components/site/OgBrandCrest";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#0e1a2b",
          fontFamily: "Georgia, 'Times New Roman', serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Background glow — single child only so no display:flex needed */}
        <div
          style={{
            position: "absolute",
            top: "-100px",
            right: "-100px",
            width: "600px",
            height: "600px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(198,169,122,0.07) 0%, transparent 70%)",
            display: "flex",
          }}
        />

        {/* Top gold line */}
        <div
          style={{
            width: "100%",
            height: "2px",
            background: "linear-gradient(90deg, transparent 0%, #c6a97a 30%, #d6bd92 50%, #c6a97a 70%, transparent 100%)",
            display: "flex",
          }}
        />

        {/* Main content */}
        <div
          style={{
            display: "flex",
            flex: 1,
            padding: "52px 72px 48px",
            flexDirection: "column",
          }}
        >
          {/* Label row */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "28px",
            }}
          >
            <div style={{ width: "24px", height: "1px", background: "#c6a97a", display: "flex" }} />
            <span
              style={{
                fontSize: "13px",
                fontFamily: "Arial, sans-serif",
                letterSpacing: "4px",
                textTransform: "uppercase",
                color: "#c6a97a",
                fontWeight: 600,
              }}
            >
              All Procedures
            </span>
            <div style={{ width: "24px", height: "1px", background: "#c6a97a", display: "flex" }} />
          </div>

          {/* Title — no br tag, two separate divs */}
          <div style={{ display: "flex", flexDirection: "column", marginBottom: "24px" }}>
            <div
              style={{
                fontSize: "88px",
                color: "#f9f6f0",
                fontWeight: 300,
                letterSpacing: "-3px",
                lineHeight: 1.0,
              }}
            >
              Procedures &amp;
            </div>
            <div
              style={{
                fontSize: "88px",
                color: "#f9f6f0",
                fontWeight: 300,
                letterSpacing: "-3px",
                lineHeight: 1.0,
              }}
            >
              Treatments
            </div>
          </div>

          {/* Gold line */}
          <div
            style={{
              width: "80px",
              height: "1px",
              background: "linear-gradient(90deg, #c6a97a, transparent)",
              marginBottom: "28px",
              display: "flex",
            }}
          />

          {/* Category pills */}
          <div
            style={{
              display: "flex",
              gap: "10px",
              flexWrap: "wrap",
              flex: 1,
              alignContent: "flex-start",
            }}
          >
            {categories.map((c) => (
              <div
                key={c}
                style={{
                  display: "flex",
                  border: "1px solid rgba(198,169,122,0.3)",
                  borderRadius: "999px",
                  padding: "6px 18px",
                  fontSize: "15px",
                  fontFamily: "Arial, sans-serif",
                  color: "rgba(247,244,237,0.65)",
                }}
              >
                {c}
              </div>
            ))}
          </div>

          {/* Bottom branding */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: "24px",
              borderTop: "1px solid rgba(198,169,122,0.15)",
              marginTop: "16px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div
                style={{
                  fontSize: "20px",
                  fontFamily: "Arial, sans-serif",
                  color: "#f9f6f0",
                  fontWeight: 600,
                  display: "flex",
                }}
              >
                Dr. Sharmistha Bhattacharyya
              </div>
              <div
                style={{
                  fontSize: "14px",
                  fontFamily: "Arial, sans-serif",
                  color: "#c6a97a",
                  display: "flex",
                }}
              >
                AIIMS-trained Plastic &amp; Aesthetic Surgeon · Across Delhi NCR · Gurgaon &amp; South Delhi
              </div>
            </div>
            <OgBrandCrest size={76} />
          </div>
        </div>

        {/* Bottom gold line */}
        <div
          style={{
            width: "100%",
            height: "2px",
            background: "linear-gradient(90deg, transparent 0%, #c6a97a 30%, #d6bd92 50%, #c6a97a 70%, transparent 100%)",
            display: "flex",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
