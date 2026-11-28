import type {LocationData} from "@/hooks/use-location";
import {geocodingService} from "@/services/geocoding/geocoding-service";
// Never retain coordinate or address cache across authenticated accounts.
export const getReverseGeocoding=async(location:LocationData):Promise<string>=>{
 const result=await geocodingService.resolvePickupAddress({lat:location.latitude,lng:location.longitude});
 return result.address??result.label;
};
