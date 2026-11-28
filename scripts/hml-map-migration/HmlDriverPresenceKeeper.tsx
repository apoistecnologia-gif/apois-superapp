import {useEffect} from "react";
import {mountHmlPresence} from "@/lib/hml-driver-presence-controller";
export function HmlDriverPresenceKeeper(){useEffect(()=>mountHmlPresence(),[]);return null;}
