
const ALLOWED_GEMINI_TOOLS = new Set([
  "search_restaurants",
  "get_restaurant_menu",
  "search_dishes",
  "get_safe_dishes",
  "view_cart",
  "add_to_cart",
  "preview_order",  
  "remove_from_cart",
  "clear_cart"
]);

function getGeminiToolDeclarations(mcpTools) {
  return mcpTools
    .filter(tool => ALLOWED_GEMINI_TOOLS.has(tool.name))
    .map(tool => ({
      name: tool.name,
      description: tool.description || "Twiggy Genie operation",
      parametersJsonSchema: tool.inputSchema
    }));
}

async function executeMcpTool(client, name, args) {
  if (!ALLOWED_GEMINI_TOOLS.has(name)) {
    throw new Error("This tool is not available for automatic AI execution");
  }

  const result = await client.callTool({
    name,
    arguments: args || {}
  });

  if (result.isError) {
    const message = (result.content || [])
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n");

    throw new Error(message || "MCP tool execution failed");
  }

  return result.content;
}

module.exports = {
  getGeminiToolDeclarations,
  executeMcpTool
};
