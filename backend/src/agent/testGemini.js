
require("dotenv").config();

const {
  generateAgentResponse
} = require("./geminiAgent");

async function testGemini() {
  try {
    const answer = await generateAgentResponse(
      "Hello Twiggy Genie! Introduce yourself in two sentences."
    );

    console.log("\nGemini response:\n");
    console.log(answer);

  } catch (error) {
    console.error("Test failed:", error.message);
  }
}

testGemini();
