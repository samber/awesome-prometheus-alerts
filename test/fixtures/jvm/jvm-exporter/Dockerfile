FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY App.java src/main/java/App.java
RUN mvn -B -q package dependency:copy-dependencies

FROM eclipse-temurin:21-jre
COPY --from=build /app/target /app
# G1 is set explicitly: a small container would otherwise get the Serial collector.
CMD ["java", "-XX:+UseG1GC", "-Xmx128m", "-cp", "/app/classes:/app/dependency/*", "App"]
