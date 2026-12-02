export interface PayloadValidationResult {
  valid: boolean;
  errors: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function checkOptionalString(obj: Record<string, unknown>, field: string, errors: string[]): void {
  if (obj[field] !== undefined && typeof obj[field] !== "string") {
    errors.push(`Field 'data.${field}' harus berupa string.`);
  }
}

function checkOptionalNumber(obj: Record<string, unknown>, field: string, errors: string[]): void {
  if (
    obj[field] !== undefined &&
    (typeof obj[field] !== "number" || Number.isNaN(obj[field]))
  ) {
    errors.push(`Field 'data.${field}' harus berupa number.`);
  }
}

function checkOptionalBoolean(obj: Record<string, unknown>, field: string, errors: string[]): void {
  if (obj[field] !== undefined && typeof obj[field] !== "boolean") {
    errors.push(`Field 'data.${field}' harus berupa boolean.`);
  }
}

type QueueValidator = (data: Record<string, unknown>, errors: string[]) => void;

const queueValidators: Record<string, QueueValidator> = {
  "email-queue": (data, errors) => {
    checkOptionalString(data, "to", errors);
    checkOptionalString(data, "subject", errors);
    checkOptionalString(data, "templateId", errors);
    checkOptionalBoolean(data, "shouldFail", errors);
  },

  "fbstar-reminder-queue": (data, errors) => {
    checkOptionalString(data, "to", errors);
  },

  "iforte-reminder-queue": (data, errors) => {
    checkOptionalString(data, "to", errors);
  },

  "employee-summary-queue": (data, errors) => {
    checkOptionalString(data, "to", errors);
    checkOptionalString(data, "targetDate", errors);
    checkOptionalString(data, "target_date", errors);
    checkOptionalNumber(data, "departmentId", errors);
    checkOptionalNumber(data, "department_id", errors);
    checkOptionalString(data, "excludedEmployeeIds", errors);
    checkOptionalString(data, "excluded_employee_ids", errors);
  },

  "iforte-graphs-sync-queue": (data, errors) => {
    checkOptionalString(data, "graphNameFilter", errors);
    checkOptionalString(data, "graph_name_filter", errors);
    checkOptionalString(data, "graphIdPrefix", errors);
    checkOptionalString(data, "graph_id_prefix", errors);
  },

  "alert-silence-queue": (data, errors) => {
    checkOptionalString(data, "attributes", errors);
    checkOptionalString(data, "contact", errors);
    checkOptionalString(data, "notify", errors);
    checkOptionalString(data, "comment", errors);
    checkOptionalString(data, "duration", errors);
    checkOptionalString(data, "end", errors);
    checkOptionalString(data, "startsAt", errors);

    if (data.matchers !== undefined) {
      if (!Array.isArray(data.matchers)) {
        errors.push("Field 'data.matchers' harus berupa array.");
      } else {
        for (let i = 0; i < data.matchers.length; i++) {
          const m = data.matchers[i];
          if (!isPlainObject(m) || typeof m.name !== "string" || typeof m.value !== "string") {
            errors.push(`Field 'data.matchers[${i}]' harus memiliki 'name' dan 'value' bertipe string.`);
          }
        }
      }
    }

    const hasAttributes = typeof data.attributes === "string" && data.attributes.trim() !== "";
    const hasMatchers = Array.isArray(data.matchers) && data.matchers.length > 0;
    if (!hasAttributes && !hasMatchers) {
      errors.push("Field 'data.attributes' atau 'data.matchers' wajib diisi untuk alert-silence-queue.");
    }
  },

  "employee-birthday-queue": (data, errors) => {
    checkOptionalString(data, "referenceDate", errors);
    checkOptionalString(data, "targetDate", errors);
    checkOptionalString(data, "to", errors);
    checkOptionalBoolean(data, "sendToEmployee", errors);

    if (data.recipients !== undefined && !isStringArray(data.recipients)) {
      errors.push("Field 'data.recipients' harus berupa array of string.");
    }
    if (data.ccPhones !== undefined && !isStringArray(data.ccPhones)) {
      errors.push("Field 'data.ccPhones' harus berupa array of string.");
    }
    if (
      data.notify !== undefined &&
      typeof data.notify !== "string" &&
      !isStringArray(data.notify)
    ) {
      errors.push("Field 'data.notify' harus berupa string atau array of string.");
    }
  },

  "nusacontact-contact-sync-queue": (data, errors) => {
    checkOptionalString(data, "phone", errors);
    checkOptionalString(data, "phoneNumber", errors);
    checkOptionalString(data, "phone_number", errors);

    const rawPhone = data.phone ?? data.phoneNumber ?? data.phone_number;
    if (typeof rawPhone !== "string" || rawPhone.trim() === "") {
      errors.push(
        "Salah satu dari 'data.phone', 'data.phoneNumber', atau 'data.phone_number' wajib diisi berupa string non-kosong."
      );
    }
  },

  "mikrotik-graphs-sync-queue": (data, errors) => {
    checkOptionalString(data, "router", errors);
    checkOptionalString(data, "graphIdPrefix", errors);
    checkOptionalString(data, "graph_id_prefix", errors);
    checkOptionalString(data, "updatedBy", errors);
    checkOptionalString(data, "updated_by", errors);

    if (data.routers !== undefined && !isStringArray(data.routers)) {
      errors.push("Field 'data.routers' harus berupa array of string.");
    }
  },
};

export function validateJobPayload(queueName: string, data: unknown): PayloadValidationResult {
  if (!isPlainObject(data)) {
    return {
      valid: false,
      errors: ["Field 'data' harus berupa JSON object."],
    };
  }

  const errors: string[] = [];
  const validator = queueValidators[queueName];
  if (validator) {
    validator(data, errors);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
