import { z } from "zod";

export const patientContactFields = {
  email: z.union([z.string().trim().max(254).email("E-mail inválido"), z.literal("")])
    .nullable().optional().transform((value) => value?.toLowerCase() ?? value),
  phone: z.union([z.string().trim().min(8, "WhatsApp inválido").max(32), z.literal("")]).optional(),
};
