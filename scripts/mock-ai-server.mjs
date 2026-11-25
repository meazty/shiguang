import http from "node:http";

const server = http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => {
    body += chunk;
  });
  request.on("end", () => {
    response.setHeader("content-type", "application/json");
    if (request.url?.includes("/models")) {
      response.end(
        JSON.stringify({
          data: [{ id: "deepseek-chat" }, { id: "deepseek-reasoner" }],
        }),
      );
      return;
    }
    response.end(
      JSON.stringify({
        id: "mock",
        choices: [
          {
            message: {
              content:
                "今天主要在打磨块样式和通知回顾。编辑器细节已经比较完整，明天适合先收尾未完成的待办，再补上 AI 回顾的提示文案。",
            },
          },
        ],
      }),
    );
  });
});
server.listen(3299, "127.0.0.1", () => console.log("mock AI on 3299"));
