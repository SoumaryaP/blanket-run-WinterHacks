import { blanketCounts } from "../utils/blanketCounts.js";
import { inventoryRequest } from "./inventory";
import { getPickupSurvey } from "./cloudSurvey";

export async function verifyQRCode(qrData, session) {
  // Check whether this is a Blanket Run QR code.

  const pattern =
    /^BR1:([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/;

  const match = pattern.exec(qrData.trim());

  if (!match) {
    throw new Error("Invalid Blanket Run QR code.");
  }

  const reservationId = match[1];

  // Fetch the latest inventory from AWS.
  const inventory = await inventoryRequest(session);

  if (inventory.pickupMode !== "QR") throw new Error("Update the AWS stack to Step 29 before distributing.");
  if (!inventory.canEdit) {
    throw new Error("Reviewer access required.");
  }

  // Find the corresponding reservation.
  const reservation = inventory.households.find(
    (household) =>
      household.reservation === reservationId
  );

  if (!reservation) {
    throw new Error(
      "Reservation does not exist or has been cancelled."
    );
  }

  if (reservation.status === "DISTRIBUTED") {
    throw new Error(
      "This QR code has already been used."
    );
  }

  if (reservation.status !== "RESERVED") {
    throw new Error("Reservation is no longer active.");
  }

  // Find the assigned distribution centre.
  const centre = inventory.centres.find(
    (item) => item.id === reservation.centre
  );

  if (!centre) {
    throw new Error("Distribution centre not found.");
  }

  // Fetch household survey details.
  const survey = await getPickupSurvey(
    reservation.code,
    session
  );

  if (survey.status !== "APPROVED") {
    throw new Error(
      "Household is no longer approved."
    );
  }

  return {
    code: reservation.code,
    reservationId,
    centreId: centre.id,
    centreName: centre.name,
    ...blanketCounts(reservation, survey),
    recipientUsername: survey.recipientUsername,
  };
}

// Confirm distribution through the existing AWS API.

export async function distributeBlankets(
  beneficiary,
  session,
  requestId,
  recipientChecked
) {
  if (!recipientChecked) throw new Error("Confirm the recipient and centre first.");
  return inventoryRequest(session, {
    recipientChecked,
    requestId,
    action: "DISTRIBUTE",
    code: beneficiary.code,
    centre: beneficiary.centreId,
    qty: beneficiary.quantity,
    reservation: beneficiary.reservationId,
  });
}
