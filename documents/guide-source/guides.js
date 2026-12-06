// The words of the short role guides (Word files in documents/user-guides). Edit here, then: npm run build:guides
// A step is a line of text, or { t: 'text', img: 'role/NN-name.png' } with a screenshot from ./shots (taken from the live portal).
const common = {
  system: 'Ittehad Automotive Dealership Management System',
  dealerships: 'Hyundai Islamabad · Jetour Ittehad · CSM Ittehad',
  version: 'Version 3.1 · December 2026',
  screenNote:
    'The screenshots were taken in the portal with a login for each role at Jetour Ittehad. Phone numbers, CNICs, emails and addresses are hidden. Hyundai Islamabad and CSM Ittehad work the same way; only the car models and a few menu items (such as Accessories vouchers, which are Jetour only) differ.',
};

const gettingStarted = (role, dash) => ({
  t: 'Log in, dashboard, notifications, leave, sign out',
  intro: 'The same for everyone.',
  steps: [
    { t: 'Open the portal in Google Chrome. Type your email and password and click Log In. If your Manager gave you a temporary password, you choose your own at the first sign-in.' },
    { t: 'The Dashboard opens first. It shows what needs your attention. Click an item to go to it. The “Action needed” box that opens after sign-in lists the work waiting for you; click Later to close it.', img: dash },
    { t: 'The bell at the top shows new notifications (new leads, cars received, comments). The tick icon shows the actions waiting for you. Notifications in the menu lists them all.' },
    { t: 'To apply for leave, click Leave applications in the menu, then + Apply for leave. Choose the type, the dates and the reason, then Submit. You are notified when it is approved.', img: { sales: 'sales/12-leave.png', cro: 'cro/11-leave.png', manager: 'manager/19-leave.png' }[role] },
    { t: 'When you finish, click your name at the top right and choose Sign out. “My account” in the same menu changes your password.' },
  ],
});

const guides = [
  // ------------------------------------------------------------------------------------------------ Salesperson
  {
    file: 'Salesperson-Guide.docx',
    title: 'Salesperson',
    subtitle: 'User Guide',
    audience: 'For: salespeople at Hyundai Islamabad, Jetour Ittehad and CSM Ittehad',
    oneLine: 'You log walk-in and phone customers as leads, follow them up, give quotations, sell PPF and (at Jetour) accessories, and convert the customers who book. You see only your own leads and orders.',
    menu: 'Your menu: Dashboard, Activity, Notifications · Sales: Leads, Lost leads, Deliveries, Sales orders, Quotations, PPF slots, PPF cars & vouchers, Accessories vouchers (Jetour), Leave applications · Our reports: Track record.',
    flow: [
      'Log the lead (a walk-in or a call).',
      'Follow it up: record every call, set an appointment, give a quotation.',
      'The customer books: convert the lead with their details and payment.',
      'The Sales Admin raises the sales order; the Delivery Team brings the car.',
      'Follow your customer’s car under Deliveries until it is handed over.',
    ],
    tasks: [
      gettingStarted('sales', 'sales/01-dashboard.png'),
      {
        t: 'Create a lead',
        intro: 'Log every walk-in or call, so it is followed up and counted in your record.',
        steps: [
          { t: 'Click Leads in the menu, then + New Lead (also on the dashboard).', img: 'sales/02-leads.png' },
          { t: 'Fill in the customer’s name, phone (digits only, e.g. 03001234567), the source (Walk-in, Phone…) and the model they want. Email, variant, colour, test drive and notes are optional. Click Create lead.', img: 'sales/03-new-lead.png' },
        ],
        note: 'A phone number can have only one open lead. If the number already belongs to another salesperson, the portal says so and offers Send to Assistant Manager: they decide who keeps the customer.',
      },
      {
        t: 'Find a lead, follow it up',
        intro: 'After every call or meeting, record what the customer said. Three follow-ups are needed before a lead can be marked exhausted; the next one is due on day 2, day 5 and about day 11.',
        steps: [
          { t: 'On Leads, search by name, phone, PBO, CNIC or chassis. The boxes at the top count the leads by status; the period buttons (Today, 1 week, Last 30 days, All time) narrow the list. Click a customer’s name to open the lead.', img: 'sales/02-leads.png' },
          { t: 'On the lead, under Follow-ups, choose the outcome, write your remarks and click Record. If the customer is not interested, say so and tick the box to mark the lead lost: it moves to Lost leads.', img: 'manager/05-lead-followups.png' },
          { t: 'To book a showroom visit or a test drive, click Set appointment, pick the date and time, add a note and Save. You are reminded on the day.', img: 'manager/31-appointment.png' },
        ],
        note: 'The lead pages in the screenshots are shown with the Sales Manager’s login; your own lead pages look the same.',
      },
      {
        t: 'Give a quotation',
        intro: 'Quotations are made from the lead, in the dealership’s own format.',
        steps: [
          { t: 'On the lead, under Quotations & PPF, click + Vehicle quotation. Choose the variant code, check the price, freight and tax, and click Save & preview.', img: 'manager/06-lead-quotations.png' },
          { t: 'Choose “Letterhead paper (print)” or “Full page (WhatsApp / email)”, then Print, Download PDF or Send on WhatsApp.' },
          { t: 'For a customer who only wants a price: Quotations in the menu → Create quotation, without a lead.', img: 'sales/04-quotations.png' },
        ],
      },
      {
        t: 'Sell PPF (paint protection film)',
        intro: 'Record the film the customer bought, its price and what was paid, and book the day the car goes to the PPF bay.',
        steps: [
          { t: 'On the lead click + PPF voucher, or PPF cars & vouchers → Create PPF voucher. Fill in the customer’s name, email, CNIC (required), address and phone, then the model, variant, chassis and engine numbers.', img: 'sales/05-ppf-new.png' },
          { t: 'Choose the coverage, the finish and the protection package, then enter the price, the discount and what was paid. Pick a free day for the car on the calendar: the next free day is chosen for you, and a day that is taken cannot be picked. Click Save & preview.' },
          { t: 'PPF slots shows your own booked days; open one to see the voucher and when the car was received and finished. PPF cars & vouchers lists every voucher.', img: 'sales/06-ppf-vouchers.png' },
        ],
      },
      {
        t: 'Accessories voucher (Jetour only)',
        intro: 'Sell accessories and fitting from Jetour’s price list.',
        steps: [
          { t: 'Click Accessories vouchers in the menu, then New voucher.', img: 'sales/07-accessories.png' },
          { t: 'Enter the customer’s name, contact number and email, and the CNIC or the NTN (one of the two is required). PBO, chassis and engine numbers and “Referred by” are optional. Tick the items: the discount is worked out from the number of items, and the installation carries 5% tax. Click Save and view.', img: 'sales/08-accessories-new.png' },
          { t: 'Record what the customer paid with Payments, then print the voucher. “Price list” → Print list prints Jetour’s list for the customer.' },
        ],
      },
      {
        t: 'Convert a lead (the customer books)',
        intro: 'When the customer books, convert the lead with their details and payment. The Sales Admin then raises the order.',
        steps: [
          { t: 'On the lead click Convert to Lead.' },
          { t: 'Choose Individual or Corporate. An individual needs a CNIC (NTN optional); a company needs its NTN (CNIC optional). Email is optional. Fill in the address, the occupation and “Referred by” if someone referred the customer.' },
          { t: 'Choose the variant and colour: the price fills in by itself. Tick Partial payment (enter the car’s total price and the amount paid) or Full payment.' },
          { t: 'Choose how it was paid (pay order, cheque, online…), the bank from the list (or “Other” to type it) and the reference number (required). Click Confirm conversion.' },
        ],
        note: 'After conversion the lead shows “Converted”. When the Admin raises the order it becomes “Processing”, and “Completed” once the car is delivered.',
      },
      {
        t: 'Follow your customer’s order and car',
        intro: 'See where your customer’s car is, without asking anyone.',
        steps: [
          { t: 'Sales orders lists your customers’ orders. Open one to see the price, the payments, the invoice status and the car.', img: 'sales/09-orders.png' },
          { t: 'Deliveries shows each car by stage: waiting for a car, in transit, received, delivered. Tell the customer when the car is received.', img: 'sales/10-deliveries.png' },
          { t: 'Track record (Our reports) downloads your monthly record as PDF or CSV.', img: 'sales/11-track-record.png' },
        ],
      },
    ],
    help: [
      'Forgotten password or locked out: ask your Sales Manager to reset it.',
      'Customer details wrong after conversion: ask the Sales Admin to correct them on the order.',
      'A lead belongs to the wrong person: ask the Assistant Manager to reassign it.',
    ],
  },

  // ------------------------------------------------------------------------------------------------ CRO
  {
    file: 'CRO-Guide.docx',
    title: 'CRO',
    subtitle: 'User Guide',
    audience: 'For: the Customer Relations Officers (CRO)',
    oneLine: 'You call the social media (Meta ad) leads, book showroom visits, convert the customers who book, and call customers whose service is due. You can also give quotations, PPF vouchers and (at Jetour) accessories vouchers.',
    menu: 'Your menu: Dashboard · Sales: Leads, Social media leads, Salesperson leads, Lost leads, Deliveries, Sales orders, Quotations, PPF slots, PPF cars & vouchers, Accessories vouchers (Jetour), Leave applications · After sales: Services due, Appointments · Customers & vehicles.',
    flow: [
      'A social media lead arrives under Social media leads.',
      'You call the customer: record every call as a follow-up (at least 3 before a lead is exhausted).',
      'The customer visits: mark the visit. If a salesperson deals with them, the lead stays with you and shows who dealt with the customer.',
      'The customer books: convert the lead. The Sales Admin raises the order.',
    ],
    tasks: [
      gettingStarted('cro', 'cro/01-dashboard.png'),
      {
        t: 'Work the social media leads',
        intro: 'Every lead from the Meta ads of your dealership arrives here, with the campaign and the customer’s city.',
        steps: [
          { t: 'Click Social media leads in the menu. New leads are on top; use the period buttons and filters to narrow the list. (The screenshot shows an empty list because no Meta lead had arrived yet.)', img: 'cro/02-social-leads.png' },
          { t: 'Open a lead and call the customer. Under Follow-ups choose the outcome, write your remarks and click Record.', img: 'manager/05-lead-followups.png' },
          { t: 'When the customer agrees to come, click Set appointment; when they come, mark the visit.', img: 'manager/31-appointment.png' },
          { t: 'Not interested: say so and tick the box to mark the lead lost. It moves to Lost leads.' },
          { t: 'If the customer visits and a salesperson enters the same phone number as a walk-in, the lead stays with you and shows “Social media · Deal by [name]”.' },
        ],
        note: 'To log a lead yourself (a call), click + New Lead: the source starts as Phone.',
      },
      {
        t: 'See the salespeople’s leads',
        intro: 'You can look at the salespeople’s leads (read-only).',
        steps: [{ t: 'Click Salesperson leads in the menu. Use the filters (status, salesperson, period) to find a customer.', img: 'cro/03-salesperson-leads.png' }],
      },
      {
        t: 'Create a lead and convert it',
        intro: 'The same as for a salesperson.',
        steps: [
          { t: 'Click + New Lead. Fill in the name, phone, source and model, then Create lead.', img: 'cro/04-new-lead.png' },
          { t: 'When the customer books, open the lead and click Convert to Lead. An individual needs a CNIC; a company needs its NTN. Email is optional. Choose the variant (the price fills in), partial or full payment, how it was paid, the bank and the reference number (required). Click Confirm conversion.' },
        ],
      },
      {
        t: 'Quotation, PPF voucher and accessories voucher',
        intro: 'You can issue all three.',
        steps: [
          { t: 'Quotation: Quotations in the menu → Create quotation, or + Vehicle quotation on a lead. Print, Download PDF or Send on WhatsApp.', img: 'cro/05-quotations.png' },
          { t: 'PPF voucher: PPF cars & vouchers → Create PPF voucher (or + PPF voucher on a lead). The customer’s CNIC is required. Pick a free day for the car.', img: 'cro/07-ppf-new.png' },
          { t: 'Accessories voucher (Jetour only): Accessories vouchers → New voucher. Enter the name, contact number, email and a CNIC or an NTN, tick the items, then Save and view. Record the payment and print.', img: 'cro/09-accessories-new.png' },
        ],
      },
      {
        t: 'Call customers whose service is due',
        intro: 'After sales, you call customers when their car’s service is due.',
        steps: [
          { t: 'Open After sales → Services due (call list). Call the customer and record the result.', img: 'cro/10-services-due.png' },
          { t: 'If the customer agrees, book an appointment: it shows under Appointments for the service advisors.' },
        ],
      },
    ],
    help: [
      'Forgotten password: ask your Sales Manager to reset it.',
      'A lead already belongs to someone: the portal says so. Send it to the Assistant Manager to decide.',
    ],
  },

  // ------------------------------------------------------------------------------------------------ Sales Admin
  {
    file: 'Sales-Admin-Guide.docx',
    title: 'Sales Admin',
    subtitle: 'User Guide',
    audience: 'For: the Sales Admin',
    oneLine: 'You raise the sales order for every converted customer, record the payments, record the vehicle invoice from the maker, prepare the delivery documents and hand the car over. You can edit everything on an order.',
    menu: 'Your menu: Dashboard · Sales: Leads, Lost leads, Deliveries, Open stock, Sales orders, Payments, Cars delivered, Invoices received, Invoices not received, Leave applications · Our reports · Customers & vehicles.',
    flow: [
      'A salesperson converts a lead: it appears on your dashboard as a converted lead that needs a sales order.',
      'You raise the sales order with the PBO number.',
      'You record every payment on the order.',
      'The Delivery Team gets the car and records the PDI; you can mark the car received too.',
      'You record the invoice, print the delivery documents and mark the car delivered.',
    ],
    tasks: [
      gettingStarted('admin', 'admin/01-dashboard.png'),
      {
        t: 'Raise a sales order',
        intro: 'Every converted lead needs a sales order, with the PBO number from the head-office system.',
        steps: [
          { t: 'On your dashboard, “Converted leads need a sales order” lists them. Open the lead and use Raise sales order: choose the order type, enter the PBO number and the customer’s CNIC (a company: its NTN). The price is filled in from the lead.', img: 'admin/21-lead-processing.png' },
          { t: 'Check the price, the discount and the expected delivery, then click Raise sales order. The order opens, booked.' },
          { t: 'Sales orders lists every order; search by PBO, order number, customer, chassis or phone.', img: 'admin/03-orders.png' },
        ],
      },
      {
        t: 'Everything on an order',
        intro: 'The order page shows everything entered on the lead and the order, in sections: details, payments, delivery documents, vehicle, logistics, PDI, delivery clearance, vehicle invoice and history.',
        steps: [
          { t: 'Open the order. The top shows the order’s steps (Booked → Delivered → Invoice received → Invoice given to customer) and all the details.', img: 'admin/04-order-detail.png' },
          { t: 'Click Edit to change anything: PBO number, customer name, CNIC, NTN, email, address, salesperson, model, price, discount and more. The address printed on the delivery documents comes from here. Save changes.', img: 'admin/07-order-edit.png' },
          { t: 'Cancel order cancels it if the customer withdraws.' },
        ],
      },
      {
        t: 'Record payments',
        intro: 'Record every payment received: the booking, part payments and the final payment.',
        steps: [
          { t: 'Click Payments in the menu. Search by PBO, order number, customer or phone; the filters show All, Balance due or Fully paid. Click Add payment on an order.', img: 'admin/02-payments.png' },
          { t: 'On the order, under Payments, you see the order total, what is received and the balance due. Click + Record payment.', img: 'admin/05-order-payments.png' },
          { t: 'Choose the payment (booking, part payment, final), the amount and the date received, the instrument (pay order, cheque, online…), the reference number and the bank from the list. The reference and the bank are required for every instrument except cash. Click Save payment.', img: 'admin/06-payment-form.png' },
          { t: 'To correct a payment, click Edit next to it. The form opens filled in: change what is wrong (amount, date, instrument, reference, bank, note), write the reason (required) and click Save changes. The old and new values and your reason are kept in the order’s history.', img: 'admin/24-payment-edit.png' },
          { t: 'If only Rs 1 to 5 is left, a button “All payments cleared” appears: one click clears it (the order total comes down by that amount).' },
        ],
        note: 'A payment entered by mistake can be removed with Remove, and a wrong one corrected with Edit. Neither is possible once the car is cleared for delivery.',
      },
      {
        t: 'The car: chassis, in transit, received',
        intro: 'You can also register cars, mark them in transit and mark them received.',
        steps: [
          { t: 'Open stock lists the cars in stock. New stock vehicle registers a car: model, chassis (VIN), engine number, colour and year.', img: 'admin/17-open-stock.png' },
          { t: 'On the order, Logistics shows the car’s stage: Booked → In transit → Received. Click Mark in transit when the maker has sent it.', img: 'admin/08-logistics-in-transit.png' },
          { t: 'When the car arrives, click Mark received. The PDI (pre-delivery inspection) is asked first: PDI done, PDI pending or PDI not clear (describe the issue). Click Save PDI and mark received.', img: 'admin/09-pdi-form.png' },
          { t: 'Deliveries lists every booked order by stage; the Received tab shows the cars at the dealership.', img: 'admin/19-deliveries-received.png' },
        ],
      },
      {
        t: 'Vehicle invoice from the maker',
        intro: 'Record the invoice when it arrives for the customer’s car.',
        steps: [
          { t: 'On the order, under Vehicle invoice (from the manufacturer), click Record invoice received and enter the invoice number and date.', img: 'admin/14-vehicle-invoice.png' },
          { t: 'Invoices received and Invoices not received in the menu list the orders by status.', img: 'admin/16-invoices-not-received.png' },
        ],
      },
      {
        t: 'Delivery documents and mark delivered',
        intro: 'Print the papers for the customer, then record the hand-over.',
        steps: [
          { t: 'On the order, under Delivery documents, click Open and print on the Vehicle Delivery Acceptance Note, the Delivery Note, the Undertakings or the Gate Pass, or Open and print all.', img: 'admin/12-delivery-documents.png' },
          { t: 'The receiver starts as the customer. If someone else takes the car, untick the box and type their name, contact and CNIC. If the address or CNIC is empty, type it in the box on the left. Look at the preview, click Save, then Print or Download PDF.', img: 'admin/13-all-documents.png' },
          { t: 'Click Mark as delivered. Tick PDI done and Documents ready, enter the date delivered and the odometer reading (km), then click Mark as delivered. The order closes and the customer becomes the owner. Who delivered the car is recorded for you.', img: 'admin/11-delivered-form.png' },
          { t: 'The order then shows “Car received on [date and time] by [name]” and “Car delivered on [date and time] by [name]”, with the PDI status.', img: 'admin/15-received-delivered.png' },
          { t: 'The Delivery card at the bottom of the order says what was done: “Car handed over on [date]” and, below it, “Delivery note created [date and time] by [name] ([role])”, with the Delivery note button to print it again.', img: 'admin/23-delivery-section.png' },
        ],
        note: 'If the order still has a balance, the car must be cleared first (Delivery clearance on the order), or the balance paid.',
      },
      {
        t: 'Reports',
        intro: 'Our reports → All reports has a card for each report, with Preview, Print, PDF and Excel.',
        steps: [{ t: 'Choose the period at the top, then open the Bookings report, the Delivered cars report, the Invoices received report, the Delivery report or a stock sheet.', img: 'admin/20-reports.png' }],
      },
    ],
    help: [
      'A document is missing the receiver, address or CNIC: type it in the box on the left of the document before printing.',
      'The customer’s details are wrong: open the order, click Edit and correct them.',
    ],
  },

  // ------------------------------------------------------------------------------------------------ Sales Manager
  {
    file: 'Sales-Manager-Guide.docx',
    title: 'Sales Manager',
    subtitle: 'User Guide',
    audience: 'For: the Sales Managers (the Assistant Managers do most of the same)',
    oneLine: 'You see every lead and order of the dealership, watch the team’s performance, reassign leads, approve leave, keep the staff logins and can correct orders. Everything a salesperson does, you can do too.',
    menu: 'Your menu: Dashboard · Sales: Leads, Social media leads, Lost leads, Deliveries, Open stock, Sales orders, Cars delivered, Invoices received / not received, Quotations, PPF slots, PPF cars & vouchers, Accessories vouchers, Document formats, Variant codes · Our reports: All reports, Leads report, Delivery report, Track record, Team report · Customers & vehicles · Administration: Users & staff.',
    flow: [
      'Watch the dashboard and the team report.',
      'Look at every salesperson’s leads; reassign when someone is away.',
      'Decide duplicate customers and approve leave.',
      'Follow the orders and the cars to delivery.',
      'Keep the staff list and the document formats up to date.',
    ],
    tasks: [
      gettingStarted('manager', 'manager/01-dashboard.png'),
      {
        t: 'See every lead',
        intro: 'You see the whole dealership, not only your own leads.',
        steps: [
          { t: 'Leads lists the salespeople’s leads. The boxes at the top count them by status; the Salesperson filter shows one person; the period buttons change the dates. Social media leads are in their own menu item.', img: 'manager/02-leads.png' },
          { t: 'Click a customer to open the lead: the details, the appointment, the salesperson, the quotations and PPF vouchers, and the follow-ups.', img: 'manager/04-lead-detail.png' },
          { t: 'Duplicate customers lists leads that a salesperson found already belonged to someone. Open one to reassign it or convert it.', img: 'manager/08-duplicate-customers.png' },
          { t: 'Lost leads lists the customers who were not interested.', img: 'manager/09-lost-leads.png' },
        ],
      },
      {
        t: 'Reassign a lead',
        intro: 'Give a lead to another salesperson, for example when someone is on leave.',
        steps: [
          { t: 'On the lead, under Salesperson, choose who to give it to, write the reason and click Reassign. Its quotations and PPF vouchers go with it; an order already raised stays credited to the original salesperson.', img: 'manager/07-reassign.png' },
          { t: '+ New Lead lets you log a lead for a salesperson: choose the Salesperson (or leave it to keep the lead yourself).', img: 'manager/03-new-lead.png' },
        ],
      },
      {
        t: 'Orders, cars and invoices',
        intro: 'Follow every order from booking to delivery.',
        steps: [
          { t: 'Sales orders lists every order of the dealership.', img: 'manager/10-orders.png' },
          { t: 'Open an order for the details, payments, delivery documents, the car, the PDI and the history. You can edit an order’s details.', img: 'manager/11-order-detail.png' },
          { t: 'Deliveries shows every car by stage (waiting, in transit, received, delivered), newest first.', img: 'manager/14-deliveries.png' },
          { t: 'Invoices not received lists the orders whose vehicle invoice has not arrived; you can record it on the order.', img: 'manager/15-invoices-not-received.png' },
        ],
      },
      {
        t: 'Watch the team and read the reports',
        intro: 'Figures per salesperson and per day.',
        steps: [
          { t: 'Team report: choose the From and To dates to see leads, walk-ins, follow-ups, conversions and orders for each person.', img: 'manager/16-team-report.png' },
          { t: 'All reports: the Bookings report, Delivered cars, Invoices received and the Delivery report, with Preview, Print, PDF and Excel.', img: 'manager/17-reports.png' },
          { t: 'Track record: each salesperson’s monthly conversions, cars and PPF sales, as PDF or CSV.', img: 'manager/18-track-record.png' },
        ],
      },
      {
        t: 'Approve leave',
        intro: 'The sales team’s leave applications come to you.',
        steps: [{ t: 'Click Leave applications, open one that is waiting for approval and click Approve leave, or write a note and Reject. The applicant is notified.', img: 'manager/19-leave.png' }],
      },
      {
        t: 'Staff logins',
        intro: 'You hire, reset and deactivate the sales staff of your dealership.',
        steps: [
          { t: 'Users & staff lists your people with their role and last sign-in (in red when someone has not signed in for 7 days).', img: 'manager/20-users.png' },
          { t: 'New user: enter the email, name, phone and a first password, choose the dealership and the role (Salesperson, CRO, Sales Admin, Assistant Manager, Delivery Team) and click Create user. They choose their own password at the first sign-in.', img: 'manager/21-user-new.png' },
          { t: 'Open a user to reset a forgotten password (Reset password gives a temporary one) or to hand their open leads to someone else.', img: 'manager/22-user-detail.png' },
          { t: 'When someone leaves: first Hand over their open leads, then Edit, untick Active and Save changes. They are signed out and cannot sign in.' },
        ],
      },
      {
        t: 'Formats, variant codes and Jetour prices',
        intro: 'What prints, and what the quotation refers to.',
        steps: [
          { t: 'Document formats: choose Quotation, PPF voucher or Leave form. Upload the dealership stamp and the signature, check with Preview, then Save format.', img: 'manager/23-formats.png' },
          { t: 'Variant codes lists the codes and descriptions used in quotations. Add or import them there.', img: 'manager/24-variant-codes.png' },
          { t: 'Jetour accessories: Accessories vouchers → Price list: set the price and installation charge of each item (Save), add or remove items, and Print list.', img: 'manager/26-accessories-prices.png' },
        ],
      },
    ],
    help: [
      'A customer’s details are wrong after conversion: the Sales Admin corrects them on the order.',
      'You cannot find a lead: use Search (name, phone, PBO, CNIC or chassis) and set the period to All time.',
    ],
  },

  // ------------------------------------------------------------------------------------------------ Delivery Team
  {
    file: 'Delivery-Team-Guide.docx',
    title: 'Delivery Team',
    subtitle: 'User Guide',
    audience: 'For: the Delivery Team',
    oneLine: 'You register incoming cars in open stock, give them to booked orders, move them through logistics (in transit, received), record the PDI and hand the car over to the customer.',
    menu: 'Your menu: Dashboard · Sales: Deliveries, Open stock, Sales orders, Cars delivered, Leave applications · Our reports: Delivery report. At the top of the menu (and at the top left of the dashboard) you choose the dealership.',
    flow: [
      'Register the car in Open stock, or enter its chassis and engine on the booked order.',
      'The car is marked in transit when the maker has sent it.',
      'The car arrives: record the PDI and mark it received.',
      'Print the delivery documents and mark the car delivered.',
    ],
    tasks: [
      gettingStarted('delivery', 'delivery/01-dashboard.png'),
      {
        t: 'Choose the dealership, read your dashboard',
        intro: 'You work for more than one dealership, so you choose which one you are looking at.',
        steps: [
          { t: 'Under “Dealership” at the top of the left menu, and again at the top left of the dashboard, pick Jetour Ittehad, Hyundai Islamabad or CSM Ittehad (or All dealerships). Both drop-downs are the same choice. It starts on Jetour Ittehad each time you sign in.' },
          { t: 'Everything then shows only that dealership: the dashboard, Deliveries, Open stock, Sales orders and the reports. Change it whenever you work on another dealership’s cars.' },
          { t: 'The dashboard shows what needs you: cars ready to hand over, orders past their expected delivery, cars received more than 3 days ago and not handed over yet, and orders still waiting for a car. Below it, “Cars allocated, on their way” lists the cars to receive; click one, or use the Vehicle received button when a car arrives.', img: 'delivery/01-dashboard.png' },
        ],
      },
      {
        t: 'Register a car in open stock',
        intro: 'Add each car that arrives, or is on its way.',
        steps: [
          { t: 'Click Open stock to see the cars in stock, then New stock vehicle.', img: 'delivery/02-open-stock.png' },
          { t: 'Choose the model and enter the chassis (VIN) and engine numbers, the colour and the model year. Choose “For order” if the car came for a booked order. Click Create stock vehicle.', img: 'delivery/03-stock-new.png' },
        ],
      },
      {
        t: 'Give a car to an order',
        intro: 'An order waits for a car until you allocate one.',
        steps: [
          { t: 'Deliveries → Waiting for car lists the booked orders that have no car yet.', img: 'delivery/04-deliveries-waiting.png' },
          { t: 'Open the order. Under Logistics choose a free car from open stock and click Allocate; or register the arriving car for this order. “Release to stock” frees a car again.', img: 'delivery/07-allocate.png' },
          { t: 'Or click Enter chassis / engine no. under Vehicle and type them: the car is registered for this order.', img: 'delivery/16-enter-chassis.png' },
        ],
      },
      {
        t: 'Move the car through logistics',
        intro: 'Keep the car’s stage right, so the salesperson and managers can tell the customer where it is.',
        steps: [
          { t: 'On the order, under Logistics, click Mark in transit when the car is dispatched. Deliveries → In transit lists these cars, the one entered last on top.', img: 'delivery/08-logistics-in-transit.png' },
          { t: 'When the car arrives, click Mark received. The PDI (pre-delivery inspection) is asked first: PDI done, PDI pending, or PDI not clear (describe the issue). Click Save PDI and mark received.', img: 'delivery/09-pdi-form.png' },
          { t: 'The order then shows “Car received on [date and time] by [name]” with the PDI status. Anyone can comment on the PDI (for example “please share a photo of the scratch”); Update PDI corrects it.', img: 'delivery/14-received-delivered.png' },
          { t: 'Put on hold pauses the car; Resume continues from the stage you choose.' },
        ],
      },
      {
        t: 'Documents and handing the car over',
        intro: 'Print the papers, then record the hand-over.',
        steps: [
          { t: 'On the order, under Delivery documents, click Open and print on the Acceptance Note, Delivery Note, Undertakings or Gate Pass, or Open and print all.', img: 'delivery/12-delivery-documents.png' },
          { t: 'The receiver starts as the customer: untick the box if someone else takes the car and type their name, contact and CNIC. Fill the address if empty. Look at the preview, click Save, then Print.', img: 'delivery/13-all-documents.png' },
          { t: 'When the car is received, the order shows Mark as delivered. Click it, tick PDI done and Documents ready, enter the date and the odometer reading (km), and click Mark as delivered. The order closes and the customer becomes the owner. Who delivered it is recorded for you.', img: 'delivery/11-delivered-form.png' },
          { t: 'The order then shows “Car delivered on [date and time] by [name]”. The Delivery card at the bottom says “Car handed over on [date]” and, below it, “Delivery note created [date and time] by [name] ([role])”; the Delivery note button prints it again.', img: 'delivery/17-delivery-section.png' },
        ],
        note: 'There is no delivery scheduling: once the car is received it can be handed over. If the order still has a balance, the Sales Admin must clear it first.',
      },
      {
        t: 'Track deliveries and report',
        intro: 'See every booked order by stage.',
        steps: [
          { t: 'Deliveries has the tabs Waiting for car, In transit, Received and Delivered, newest first.', img: 'delivery/06-deliveries-received.png' },
          { t: 'Delivery report: cars delivered this month, this year or in a period, by model and dealership, with the average days to deliver. Print it or download it as CSV.', img: 'delivery/15-delivery-report.png' },
        ],
      },
    ],
    help: [
      'The car is not in the stock list: register it with New stock vehicle first.',
      'The balance is not paid: ask the Sales Admin to record the payment or clear the car.',
    ],
  },

  // ------------------------------------------------------------------------------------------------ PPF Team
  {
    file: 'PPF-Team-Guide.docx',
    title: 'PPF Team',
    subtitle: 'User Guide',
    audience: 'For: the PPF (paint protection film) team',
    oneLine: 'You run the PPF bay for all dealerships with one login: you see which days are free or booked, book cars in, receive them, mark them done and keep the PPF vouchers.',
    menu: 'Your menu: Dashboard · Sales: PPF slots, PPF cars & vouchers, Leave applications · Our reports.',
    flow: [
      'A salesperson sells PPF and books a free day; or you book a car yourself.',
      'The car arrives: you mark it received and record how it came (marks, pictures).',
      'You do the work and mark the car done. The salesperson is told.',
      'The customer takes the car; the voucher shows when it was handed over.',
    ],
    tasks: [
      gettingStarted('ppf', 'ppf/01-dashboard.png'),
      {
        t: 'The PPF bay: slots',
        intro: 'PPF slots shows the bay as a list of days, week by week (Sunday is off).',
        steps: [
          { t: 'Click PPF slots. Each day is Free, Booked, In the bay, Done or Closed. A booked day shows the customer, the car, the chassis and the Salesperson, and when it will be ready.', img: 'ppf/02-slots.png' },
          { t: 'Click a booked day to open its page: the car, the Salesperson, the amount and every detail of the voucher. “Open PPF voucher” goes to the voucher itself.', img: 'ppf/03-day-page.png' },
        ],
      },
      {
        t: 'Book a car into the bay, or close a day',
        intro: 'Book a car yourself (a car with no PPF voucher yet), or close a day.',
        steps: [
          { t: 'On PPF slots click Book this day under a free day. Choose the dealership; the customer, phone, model, variant, engine and chassis numbers, registration, the Salesperson and the amount are optional. Click Book this day.', img: 'ppf/04-book-day.png' },
          { t: 'Close this day (in the same window) shuts a day for a holiday or when the bay is busy: nobody can book it until you reopen it.' },
          { t: 'A second car on the same day: open the day and click Add another car on this day.' },
          { t: 'To cancel, open the day and click Cancel booking: the day becomes free.' },
        ],
      },
      {
        t: 'Receive the car and finish the work',
        intro: 'Keep the bay up to date: the salesperson and the customer depend on it.',
        steps: [
          { t: 'When the car arrives open its day and click Mark car received.' },
          { t: 'On the PPF voucher, the “Car received and pictures” section shows the hand-over date, who received the car and the pictures by the salesperson and by the PPF team (up to 25 for each side of the car). Click Mark as received and add pictures. These are for information only; none of it prints on the voucher.', img: 'ppf/07-car-received.png' },
          { t: 'When the work is finished, open the day and click Mark done. The estimate date becomes today and the salesperson is notified.' },
          { t: 'Edit details corrects the customer, car or amount on a booking.' },
        ],
      },
      {
        t: 'PPF vouchers',
        intro: 'Every voucher is under PPF cars & vouchers.',
        steps: [
          { t: 'Search by voucher number, customer, phone, PBO or chassis, and filter by salesperson and period.', img: 'ppf/05-vouchers.png' },
          { t: 'Open a voucher to see every detail and the history, and to View, download or print it.', img: 'ppf/06-voucher-detail.png' },
          { t: 'Create PPF voucher: enter the customer, their CNIC (required), the model and variant, chassis and engine, the coverage, finish, protection package, film brand and the price, then pick the day.', img: 'ppf/08-voucher-new.png' },
        ],
      },
    ],
    help: [
      'A day cannot be picked: it is already taken; choose another day or add a car to it.',
      'A salesperson asks when the car will be ready: open the day; the estimate date is on it.',
    ],
  },
];

module.exports = { common, guides };
