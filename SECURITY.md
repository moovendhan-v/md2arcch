# Security

Please do not describe a security problem in a public issue.

Open the **Security** tab of this repository and choose **Report a vulnerability**. If that button is not there, open an issue that only says
you found a security problem, without any details, and you will be told where to send them.

Say what someone could do with it, and the steps to see it happen. Only test with your own account and your own repositories.

The website always runs the latest commit of `main`, so fixes go there. Fixes to the VS Code extension and `md2arch-mcp` come with their next version.

## What matters most here

- The GitHub token of a user stays on the server side, in an encrypted httpOnly cookie. Page scripts must not be able to read it.
- Diagrams, custom icons and shared links come from other people. Nothing in them may run as code.
- What is in a shared link is after the `#`, and must not be sent to a server.
- `md2arch-mcp` only answers on the user's own computer.
