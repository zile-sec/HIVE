import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export default function GuestOrderLedger() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate("/customer-dash/my-orders");
  }, [navigate]);

  return null;
}
