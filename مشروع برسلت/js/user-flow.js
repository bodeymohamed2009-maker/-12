// Derived from: "Text Document … (4).txt" (project user flow + Firestore structure)
// Exposed as window.SMARTCARE_FLOW for SPA rendering.
window.SMARTCARE_FLOW = {
  parentFlow: [
    { key: "register", ar: "إنشاء حساب", en: "Register" },
    { key: "add_child", ar: "إضافة طفل", en: "Add child" },
    { key: "connect", ar: "ربط السوار", en: "Connect bracelet" },
    { key: "monitor", ar: "مراقبة لحظية", en: "Monitor" },
    { key: "alerts", ar: "تنبيهات فورية", en: "Receive alerts" },
    { key: "manage", ar: "إدارة الصحة", en: "Manage health" }
  ],
  doctorFlow: [
    { key: "scan", ar: "مسح QR أو إدخال الرقم القومي", en: "Scan QR / Enter National ID" },
    { key: "view", ar: "عرض البيانات", en: "View data" },
    { key: "diagnose", ar: "إضافة تشخيص", en: "Add diagnosis" },
    { key: "verify", ar: "حفظ سجل مُعتمد", en: "Save verified record" }
  ],
  firestoreCollections: [
    { name: "Users", fields: ["id", "name", "email", "role"] },
    { name: "Children", fields: ["id", "user_id", "name", "birth_date", "weight", "allergies", "national_id"] },
    { name: "Vitals", fields: ["id", "child_id", "temperature", "timestamp"] },
    {
      name: "MedicalHistory",
      fields: [
        "id",
        "child_id",
        "diagnosis",
        "medications",
        "notes",
        "doctor_name",
        "doctor_id",
        "source",
        "verified",
        "created_by",
        "date",
        "timestamp"
      ]
    },
    { name: "Medications", fields: ["id", "child_id", "medicine_name", "dosage", "schedule_time", "status"] },
    { name: "Vaccinations", fields: ["id", "child_id", "vaccine_name", "due_date", "status"] },
    { name: "Alerts", fields: ["id", "child_id", "type", "message", "severity", "timestamp"] },
    { name: "QR_Tokens", fields: ["token", "child_id", "expires_at", "access_type", "usage_limit"] }
  ]
};

