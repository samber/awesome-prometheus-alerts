FROM maven:latest AS build
WORKDIR /app
COPY pom.xml .
COPY App.java src/main/java/App.java
RUN mvn -B -q package dependency:copy-dependencies

FROM eclipse-temurin:latest
COPY --from=build /app/target /app
# G1 is set explicitly: a small container would otherwise get the Serial collector.
CMD ["java", "-XX:+UseG1GC", "-Xmx128m", "-cp", "/app/classes:/app/dependency/*", "App"]
