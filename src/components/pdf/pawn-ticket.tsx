import React from "react";
import {
  Document, Page, Text, View, StyleSheet, Font,
} from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: { padding: 30, fontSize: 9, fontFamily: "Helvetica" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  logo: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  company: { fontSize: 8, color: "#444" },
  ticketNo: { fontSize: 14, fontFamily: "Helvetica-Bold", textAlign: "right" },
  table: { border: "1 solid #999", marginTop: 8 },
  row: { flexDirection: "row", borderBottom: "1 solid #ccc" },
  cell: { padding: "4 6", flex: 1 },
  cellLabel: { padding: "4 6", width: 140, backgroundColor: "#f0f0f0", fontFamily: "Helvetica-Bold" },
  sectionHeader: { backgroundColor: "#c00", color: "#fff", padding: "4 6", fontFamily: "Helvetica-Bold" },
  bold: { fontFamily: "Helvetica-Bold" },
  terms: { fontSize: 7.5, marginTop: 8, color: "#333", lineHeight: 1.4 },
  footer: { fontSize: 7.5, marginTop: 12, textAlign: "center", color: "#444", borderTop: "1 solid #ccc", paddingTop: 6 },
  interestTable: { flexDirection: "row", marginTop: 8, gap: 8 },
  box: { flex: 1, border: "1 solid #999" },
  boxHeader: { backgroundColor: "#444", color: "#fff", padding: "3 5", fontFamily: "Helvetica-Bold", textAlign: "center", fontSize: 8 },
  boxRow: { flexDirection: "row", borderBottom: "1 solid #ddd", padding: "3 5" },
});

function fmt(n: any) { return `$${Number(n).toFixed(2)}`; }
function fmtDate(d: any) { return new Date(d).toLocaleDateString("en-AU", { day: "2-digit", month: "2-digit", year: "numeric" }); }

export function PawnTicketDocument({ loan }: { loan: any }) {
  const item = loan.items[0];
  const charge = loan.interestCharges[0];
  const totalWeight = loan.items.reduce((s: number, i: any) => s + Number(i.weightGrams), 0);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>{loan.branch.name.toUpperCase()} GOLD COMPANY</Text>
            <Text style={styles.company}>{loan.branch.location}</Text>
            <Text style={styles.company}>PH: {loan.branch.phone}</Text>
            <Text style={styles.company}>A.B.N. {loan.branch.abn}</Text>
          </View>
          <Text style={styles.ticketNo}>Pawn Ticket # {loan.pledgeNumber}</Text>
        </View>

        {/* Top row */}
        <View style={styles.table}>
          <View style={styles.row}>
            <View style={styles.cell}><Text style={styles.bold}>Pledge Date:</Text><Text>{fmtDate(loan.startDate)}</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>Loan Amount:</Text><Text>{fmt(loan.loanAmount)}</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>Redemption period:</Text><Text>1 Month(s)</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>Interest:</Text><Text>{fmt(loan.interestAmount)}</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>EXPIRY DATE:</Text><Text>{fmtDate(loan.expiryDate)}</Text></View>
          </View>

          {/* Customer info */}
          <View style={styles.row}>
            <View style={styles.cellLabel}><Text>Name:</Text></View>
            <View style={styles.cell}><Text>{loan.customer.fullName}</Text></View>
            <View style={[styles.cell, { width: 160 }]}>
              <Text style={styles.bold}>Customer ID</Text>
              <Text>{loan.customer.idType} (AUSTRALIA):</Text>
              <Text>{loan.customer.idNumber}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.cellLabel}><Text>Address:</Text></View>
            <View style={styles.cell}><Text>{loan.customer.address}</Text></View>
          </View>
          <View style={styles.row}>
            <View style={styles.cellLabel}><Text>Tel:</Text></View>
            <View style={styles.cell}><Text>{loan.customer.phone}</Text></View>
            <View style={[styles.cell, { width: 160 }]}>
              <Text style={styles.bold}>D.O.B</Text>
              <Text>{fmtDate(loan.customer.dob)}</Text>
            </View>
          </View>
        </View>

        {/* Items table */}
        <View style={[styles.table, { marginTop: 6 }]}>
          <View style={[styles.row, { backgroundColor: "#f0f0f0" }]}>
            <View style={[styles.cell, { flex: 3 }]}><Text style={styles.bold}>Description of goods pawned (brand, model, serial)</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>Carat/Purity</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>Total Weight</Text></View>
            <View style={styles.cell}><Text style={styles.bold}>Identifying Mark</Text></View>
          </View>
          {loan.items.map((it: any, i: number) => (
            <View key={i} style={styles.row}>
              <View style={[styles.cell, { flex: 3 }]}>
                <Text>{it.description}</Text>
                {it.brand && <Text style={{ color: "#666" }}>Brand: {it.brand}</Text>}
                {it.serial && <Text style={{ color: "#666" }}>Serial: {it.serial}</Text>}
              </View>
              <View style={styles.cell}><Text>{Number(it.carat).toFixed(1)}ct</Text></View>
              <View style={styles.cell}><Text>{Number(it.weightGrams).toFixed(2)}g</Text></View>
              <View style={styles.cell}><Text>{it.engravings || "N/A"}</Text></View>
            </View>
          ))}
        </View>

        {/* Agreement + Interest/Repayment tables side by side */}
        <View style={styles.interestTable}>
          <View style={[styles.box, { flex: 2 }]}>
            <View style={styles.boxHeader}><Text>Agreement</Text></View>
            <View style={{ padding: "4 6" }}>
              <Text style={styles.terms}>
                I the undersigned, pawn the goods described above to the pawnbroker as security for the Loan, Interest and charges on the date set out above and on the terms of this agreement.{"\n\n"}
                I understand that:{"\n"}
                • Interest charges upon this loan are required to be paid every 30 days, if an interest repayment is missed the pawnbroker is entitled to sell the goods free of any claim by me.{"\n"}
                • If I do not redeem my goods before {fmtDate(loan.expiryDate)} the pawnbroker is entitled to sell the goods free of any claim by me.{"\n"}
                • The pawnbroker is entitled to deduct from the proceeds of the sale the outstanding amount of the Loan, the interest and the reasonable costs of sale of the goods.{"\n"}
                • Where I have pawned more than one item I will not be entitled to redeem items separately. All items must be redeemed together.{"\n"}
                • Storage and Selling charges of $10 and/or 1% per day, per item, may be applied to overdue pledges and non collected paid items.{"\n\n"}
                I warrant that I am the owner of the goods.
              </Text>
              <View style={{ marginTop: 16 }}>
                <Text>Signed: ___________________________</Text>
                <View style={{ flexDirection: "row", gap: 40, marginTop: 8 }}>
                  <View><Text>Name: _________________</Text><Text style={{ fontSize: 7, color: "#666" }}>Person pawning goods</Text></View>
                  <View><Text>Signed: ________________</Text><Text style={{ fontSize: 7, color: "#666" }}>Pawnbroker/Employee</Text></View>
                </View>
              </View>
            </View>
          </View>

          <View style={{ flex: 1, gap: 6 }}>
            <View style={styles.box}>
              <View style={styles.boxHeader}><Text>INTEREST CHARGE DATES</Text></View>
              <View style={[styles.row, { backgroundColor: "#f0f0f0", padding: "2 4" }]}>
                <Text style={{ flex: 1, fontSize: 7 }}>Amount</Text>
                <Text style={{ flex: 2, fontSize: 7 }}>Start / End / Type</Text>
              </View>
              {loan.interestCharges.map((c: any, i: number) => (
                <View key={i} style={[styles.boxRow]}>
                  <Text style={{ flex: 1, fontSize: 7 }}>{fmt(c.amount)}</Text>
                  <Text style={{ flex: 2, fontSize: 7 }}>{fmtDate(c.periodStart)} to {fmtDate(c.periodEnd)}{"\n"}Monthly Interest Charge</Text>
                </View>
              ))}
            </View>

            <View style={styles.box}>
              <View style={styles.boxHeader}><Text>REPAYMENTS</Text></View>
              <View style={[styles.row, { backgroundColor: "#f0f0f0", padding: "2 4" }]}>
                <Text style={{ flex: 1, fontSize: 7 }}>Amount</Text>
                <Text style={{ flex: 1, fontSize: 7 }}>Date</Text>
              </View>
              {loan.repayments.length === 0 ? (
                <View style={styles.boxRow}><Text style={{ fontSize: 7 }}>No current repayments made</Text></View>
              ) : loan.repayments.map((r: any, i: number) => (
                <View key={i} style={styles.boxRow}>
                  <Text style={{ flex: 1, fontSize: 7 }}>{fmt(r.amount)}</Text>
                  <Text style={{ flex: 1, fontSize: 7 }}>{fmtDate(r.paidAt)}</Text>
                </View>
              ))}
            </View>

            <View style={styles.box}>
              <View style={styles.boxHeader}><Text>INTEREST APPLIED</Text></View>
              <View style={[styles.row, { backgroundColor: "#f0f0f0", padding: "2 4" }]}>
                <Text style={{ flex: 1, fontSize: 7 }}>Amount</Text>
                <Text style={{ flex: 2, fontSize: 7 }}>Date</Text>
              </View>
              {loan.interestCharges.map((c: any, i: number) => (
                <View key={i} style={styles.boxRow}>
                  <Text style={{ flex: 1, fontSize: 7 }}>+{fmt(c.amount)}</Text>
                  <Text style={{ flex: 2, fontSize: 7 }}>{fmtDate(c.periodStart)} to {fmtDate(c.periodEnd)}{"\n"}Monthly Interest Charge</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text>NOTE: Goods are not insured whilst on our premises. {loan.branch.name} and its servants will not be responsible for any damage to, or loss of, or theft of goods left in its care.</Text>
          <Text style={{ marginTop: 4 }}>Repayments by bank deposit can be made to the following account, please ensure you quote your pawn ticket number {loan.pledgeNumber} as description/reference when making a bank transfer.</Text>
          <Text style={{ marginTop: 4 }}>Payment Method Details : {loan.repayments.length} Total Payment(s):</Text>
          <Text>Payment Method: {loan.paymentMethod === "CASH" ? "Physical Cash" : "EFT"} / Payment Amount: {fmt(loan.loanAmount)}</Text>
        </View>
      </Page>
    </Document>
  );
}
