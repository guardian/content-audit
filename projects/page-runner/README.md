# page-runner

A lambda that runs a web page in a headless browser, and reports on its performance and security characteristics. It will eventually store information about that page for analysis.

Runs [playwright](https://playwright.dev/) in a Docker image.

## Setup

From the page-runner directory, run `./scripts/setup.sh`. It starts local PostgreSQL, writes the local connection settings, installs dependencies (generating the Prisma client), and applies migrations. If a step fails, fix the reported error and rerun the script.

Connect to the local database at `localhost:55432`. PostgreSQL still uses port `5432` inside its container.

## Running locally

From the page-runner directory, run a browser audit directly (no database needed):

```bash
npx playwright install chromium  # once per Playwright version
npm run audit -- 'https://www.theguardian.com/about'
```

Resource sizes are printed to the terminal. Each local run saves its screenshots and video in a new `audit-output/run-*` folder inside the page-runner directory and prints the full path. Lambda still uses `/tmp`.

The scan stops capturing screenshots when it cannot scroll farther or reaches 50 captures. It saves only the first copy of each byte-identical JPEG within the run; the video is not deduplicated.

Chromium handles page navigation directly. The audit adds timing headers only to subresource responses. If the page itself returns an HTTP error (for example, `403 Forbidden`), the audit reports the status instead of taking screenshots of the error page.

The easiest way to work on code locally is likely to run the tests, which do not require a Docker environment to run. They do require a local database, which you can spin up with `docker compose`:

```
# run the local postgres DB in the background
docker composer up -d

npm run test

# Or, if you'd like them to run on every change:
npm run test:watch
```

Tests are written with Node's [test runner.](https://nodejs.org/api/test.html)

You can also run the code in a simulated lambda environment. When running outside a lambda environment, the Docker container will use [aws-lambda-runtime-interface-emulator](https://github.com/aws/aws-lambda-runtime-interface-emulator) (`aws-rie`) to provide a local endpoint that will invoke the code as a lambda would.

First, build and run the docker image —

```
# Build a docker image, tagged with `page-runner:latest`
docker build -t page-runner:latest .

# Run a container using `page-runner:latest`, removing the container when
# it is stopped, and binding local port 6789 to port 8080 in the container
docker run --rm -ti  -p 6789:8080 page-runner:latest
```

Then, `POST` a request to the endpoint exposed by `aws-rie`. Note that the payload should be what we'd expect from [API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html#api-gateway-simple-proxy-for-lambda-input-format): JSON with a `body` field that contains a JSON string representing the data we're sending to the lambda.

```
BODY='{"body": "{\"url\": \"https://www.theguardian.com/about\"}"}'
curl -XPOST "localhost:6789/2015-03-31/functions/function/invocations" -d "$BODY"
```
