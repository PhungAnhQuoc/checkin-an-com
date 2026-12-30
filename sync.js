import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export function createPairSync({ url, anonKey, roomCode, onMessage, onMealSync, onStatus }) {
  const supabase = createClient(url, anonKey);

  async function loadInitial() {
    try {
      const [{ data: msgs, error: msgErr }, { data: meals, error: mealErr }] = await Promise.all([
        supabase
          .from("messages")
          .select("*")
          .eq("room_code", roomCode)
          .order("created_at", { ascending: true })
          .limit(100),
        supabase
          .from("meal_logs")
          .select("*")
          .eq("room_code", roomCode)
      ]);

      if (msgErr) throw msgErr;
      if (mealErr) throw mealErr;

      if (msgs) onMessage({ type: "init", items: msgs });
      if (meals) onMealSync({ type: "init", items: meals });
      onStatus?.("online");
    } catch (err) {
      onStatus?.("error", err?.message || "Lỗi kết nối Supabase");
    }
  }

  async function sendMessage(sender, text, mealRef = null) {
    const clean = text.trim();
    if (!clean) return;
    const { error } = await supabase.from("messages").insert({
      room_code: roomCode,
      sender,
      text: clean,
      meal_ref: mealRef
    });
    if (error) throw error;
  }

  async function upsertMeal(dateKey, meal, author, payload) {
    const { error } = await supabase.from("meal_logs").upsert(
      {
        room_code: roomCode,
        date_key: dateKey,
        meal,
        author,
        payload,
        updated_at: new Date().toISOString()
      },
      { onConflict: "room_code,date_key,meal" }
    );
    if (error) throw error;
  }

  async function uploadMealPhoto(blob, fileName) {
    const path = `${roomCode}/${fileName}`;
    const { error } = await supabase.storage
      .from("meal-photos")
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from("meal-photos").getPublicUrl(path);
    return data.publicUrl;
  }

  const channel = supabase
    .channel(`pair:${roomCode}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `room_code=eq.${roomCode}` },
      (payload) => onMessage({ type: "insert", item: payload.new })
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "meal_logs", filter: `room_code=eq.${roomCode}` },
      (payload) => {
        if (payload.eventType === "DELETE") return;
        onMealSync({ type: "upsert", item: payload.new });
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onStatus?.("online");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") onStatus?.("error");
    });

  return {
    loadInitial,
    sendMessage,
    upsertMeal,
    uploadMealPhoto,
    unsubscribe: () => supabase.removeChannel(channel)
  };
}
