import type {PaymentMethod,PaymentMethodCode} from "../../types/payments";
export function directPaymentMethods(rows:unknown,error?:boolean):PaymentMethod[];
export function availablePaymentChoice(methods:PaymentMethod[],preferred:unknown):PaymentMethodCode|null;
