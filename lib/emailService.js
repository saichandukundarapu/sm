
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: Number(process.env.SMTP_PORT || 465) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendOrderEmails = async ({
  order,
  customerEmail,
  invoiceBuffer,
  sendCustomer = true,
  sendAdmin = true,
  customerSubject,
  adminSubject,
}) => {
  const adminEmail = process.env.ADMIN_EMAIL;
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;

  const attachment = invoiceBuffer
    ? [
        {
          filename: `Order-${order.orderId}.pdf`,
          content: invoiceBuffer,
          contentType: "application/pdf",
        },
      ]
    : [];

  const orderDetails = `
    <h2>Order Confirmation</h2>
    <p><strong>Order ID:</strong> ${order.orderId}</p>
    <p><strong>Total:</strong> AUD $${Number(order.payAmount || 0).toFixed(2)}</p>
    <p><strong>Payment Status:</strong> ${order.paymentStatus}</p>
    <p><strong>Payment Method:</strong> ${order.paymentMethod || "Not specified"}</p>
  `;

  const results = {
    customer: { success: false },
    admin: { success: false },
  };

  if (sendCustomer && customerEmail) {
    try {
      await transporter.sendMail({
        from: `"Brisbane Surgical Supplies" <${fromAddress}>`,
        to: customerEmail,
        subject:
          customerSubject || `Your Order Confirmation - ${order.orderId}`,
        html: `
          <div style="font-family:Arial,sans-serif;color:#333;">
            <p>Thank you for choosing Brisbane Surgical Supplies.</p>
            ${orderDetails}
            <p>Please find your order document attached.</p>
          </div>
        `,
        attachments: attachment,
      });

      results.customer.success = true;
    } catch (error) {
      results.customer.error = error.message;
      console.error("Customer email error:", error);
    }
  }

  if (sendAdmin && adminEmail) {
    try {
      await transporter.sendMail({
        from: `"Brisbane Surgical Supplies" <${fromAddress}>`,
        to: adminEmail,
        subject:
          adminSubject || `New Order Received - ${order.orderId}`,
        html: `
          <div style="font-family:Arial,sans-serif;color:#333;">
            <h2>New Customer Order</h2>
            ${orderDetails}
          </div>
        `,
        attachments: attachment,
      });

      results.admin.success = true;
    } catch (error) {
      results.admin.error = error.message;
      console.error("Admin email error:", error);
    }
  }

  return results;
};
