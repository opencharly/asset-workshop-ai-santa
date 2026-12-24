// Qwen's values for a workflow, in the form of a JSON schema
export const filler = (model, signal) => async (system, content, schema) => {
	const r = await fetch(`${model.baseUrl}/chat/completions`, { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ model: model.id, temperature: 0, reasoning_effort: "none", max_tokens: 200, messages: [{ role: "system", content: system }, { role: "user", content }], response_format: { type: "json_schema", json_schema: { name: "values", strict: true, schema } } }) });
	if (!r.ok) throw new Error(`Ollama did not read the values for the workflow: ${await r.text()}`);
	return JSON.parse((await r.json()).choices[0].message.content);
};
