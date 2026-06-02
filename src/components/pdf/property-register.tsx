import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  logo: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  company: { fontSize: 8, color: "#333" },
  pledgeNo: { fontSize: 14, fontFamily: "Helvetica-Bold", textAlign: "right" },
  title: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  table: { border: "1 solid #999" },
  row: { flexDirection: "row", borderBottom: "1 solid #ccc" },
  labelCell: { width: 220, padding: "5 8", backgroundColor: "#e8e8e8", fontFamily: "Helvetica-Bold" },
  valueCell: { flex: 1, padding: "5 8" },
  sectionRow: { backgroundColor: "#555", padding: "4 8" },
  sectionText: { color: "#fff", fontFamily: "Helvetica-Bold", fontSize: 9 },
  bold: { fontFamily: "Helvetica-Bold" },
});

function fmt(n: any) { return `$${Number(n).toFixed(2)} AUD`; }
function fmtDate(d: any) {
  const dt = new Date(d);
  return dt.toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function fmtDateShort(d: any) {
  const dt = new Date(d);
  return dt.toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
}

export function PropertyRegisterDocument({ loan }: { loan: any }) {
  const interestRate = Number(loan.interestRate) * 100;
  const annualRate = ((Number(loan.interestRate) * 365) / loan.periodDays * 100).toFixed(1);
  const charge = loan.interestCharges[0];

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>{loan.branch.name.toUpperCase()} GOLD COMPANY</Text>
            <Text style={styles.company}>AUSTRALIAN SECURITIES MERCHANTS PTY LTD</Text>
            <Text style={styles.company}>{loan.branch.location}</Text>
            <Text style={styles.company}>PH: {loan.branch.phone}</Text>
            <Text style={styles.company}>A.B.N. {loan.branch.abn}</Text>
          </View>
          <Text style={styles.pledgeNo}>Pledge #: {loan.pledgeNumber}</Text>
        </View>

        <Text style={styles.title}>PROPERTY REGISTER FOR PAWNBROKERS</Text>

        <View style={styles.table}>
          {/* Section: Transaction details */}
          <View style={styles.sectionRow}><Text style={styles.sectionText}>Transaction details</Text></View>

          <View style={styles.row}>
            <Text style={styles.labelCell}>Entry number</Text>
            <Text style={styles.valueCell}>{loan.entryNumber}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Pledge number</Text>
            <Text style={styles.valueCell}>{loan.pledgeNumber}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Time and date of transaction</Text>
            <Text style={styles.valueCell}>{fmtDate(loan.createdAt)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Description of property pawned</Text>
            <View style={styles.valueCell}>
              {loan.items.map((it: any, i: number) => (
                <Text key={i} style={i > 0 ? { marginTop: 2 } : {}}>
                  <Text style={styles.bold}>Item {i + 1}:</Text> {it.description}
                </Text>
              ))}
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Brand name, model number and serial number of the property</Text>
            <View style={styles.valueCell}>
              {loan.items.map((it: any, i: number) => (
                <Text key={i}><Text style={styles.bold}>Item {i + 1}:</Text> {Number(it.weightGrams).toFixed(0)} GRAMS OF {Number(it.carat).toFixed(1)} KARAT GOLD{it.brand ? ` — ${it.brand}` : ""}{it.serial ? ` S/N: ${it.serial}` : ""}</Text>
              ))}
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Any engraving, inscription or unique marks on the property</Text>
            <View style={styles.valueCell}>
              {loan.items.map((it: any, i: number) => (
                <Text key={i}><Text style={styles.bold}>Item {i + 1}:</Text> {it.engravings || "N/A"}</Text>
              ))}
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Amount advanced $</Text>
            <Text style={styles.valueCell}>{fmt(loan.loanAmount)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Interest to be paid</Text>
            <Text style={styles.valueCell}>
              {charge ? `${fmtDateShort(charge.periodStart)} to ${fmtDateShort(charge.periodEnd)} : ${fmt(charge.amount)} (Interest Rate: ${interestRate.toFixed(2)}%)` : "—"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Redemption period</Text>
            <Text style={styles.valueCell}>{fmtDateShort(loan.startDate)} to the {fmtDateShort(loan.expiryDate)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Name and position of person who made the entry for acquiring the property</Text>
            <Text style={styles.valueCell}>{loan.staff.name} / Employee</Text>
          </View>

          {/* Section: Owner details */}
          <View style={styles.sectionRow}><Text style={styles.sectionText}>Owner details</Text></View>

          <View style={styles.row}>
            <Text style={styles.labelCell}>Name of person pawning property</Text>
            <Text style={styles.valueCell}>{loan.customer.fullName.toUpperCase()}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Address of person pawning property</Text>
            <Text style={styles.valueCell}>{loan.customer.address}{"\n"}Phone: {loan.customer.phone}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>DOB of person pawning property</Text>
            <Text style={styles.valueCell}>{fmtDateShort(loan.customer.dob)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Identification document type and number</Text>
            <Text style={styles.valueCell}>{loan.customer.idType}: {loan.customer.idNumber} (Exp: {fmtDateShort(loan.customer.idExpiry)})</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.labelCell}>Statement of ownership</Text>
            <Text style={styles.valueCell}>Customer stated they are the owner of the property pawned.</Text>
          </View>
        </View>

        <Text style={{ marginTop: 12, fontSize: 7.5, color: "#555" }}>
          This register entry is generated in compliance with s53-s55 of the Second-hand Dealers and Pawnbrokers Act 2003 (Qld) and must be available for police inspection on demand. Retention period: 7 years.
        </Text>
      </Page>
    </Document>
  );
}
